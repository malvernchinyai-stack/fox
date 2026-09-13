package com.foxmotorspares.app.ui.quotations

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Divider
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.Item
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.FoxTopBar
import com.foxmotorspares.app.ui.theme.FoxOrange
import com.foxmotorspares.app.util.formatMoney
import androidx.compose.foundation.layout.weight

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuotationEditScreen(
    repository: FoxRepository,
    quotationId: Long,
    onBack: () -> Unit,
    onSaved: (Long) -> Unit
) {
    val viewModel: QuotationEditViewModel = viewModel(
        factory = SimpleViewModelFactory { QuotationEditViewModel(repository, quotationId) }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val customers by viewModel.customers.collectAsStateWithLifecycle()
    val inventoryItems by viewModel.inventoryItems.collectAsStateWithLifecycle()

    LaunchedEffect(state.saved) {
        if (state.saved) onSaved(state.savedId)
    }

    var customerMenuExpanded by remember { mutableStateOf(false) }
    val selectedCustomer = customers.find { it.id == state.customerId }

    Scaffold(
        topBar = { FoxTopBar(title = if (quotationId == 0L) "New Quotation" else "Edit Quotation", onBack = onBack) }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .padding(20.dp)
                .verticalScroll(rememberScrollState())
        ) {
            Text("Quote #${state.quoteNumber}", style = MaterialTheme.typography.titleMedium, color = FoxOrange, fontWeight = FontWeight.Bold)
            Spacer(modifier = Modifier.padding(vertical = 8.dp))

            ExposedDropdownMenuBox(
                expanded = customerMenuExpanded,
                onExpandedChange = { customerMenuExpanded = it }
            ) {
                OutlinedTextField(
                    value = selectedCustomer?.name ?: "",
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Customer *") },
                    placeholder = { Text(if (customers.isEmpty()) "Add a customer first" else "Select customer") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = customerMenuExpanded) },
                    modifier = Modifier.menuAnchor().fillMaxWidth()
                )
                androidx.compose.material3.ExposedDropdownMenu(
                    expanded = customerMenuExpanded,
                    onDismissRequest = { customerMenuExpanded = false }
                ) {
                    customers.forEach { customer ->
                        DropdownMenuItem(
                            text = { Text(customer.name) },
                            onClick = {
                                viewModel.setCustomer(customer.id)
                                customerMenuExpanded = false
                            }
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.padding(vertical = 10.dp))
            Text("Line Items", style = MaterialTheme.typography.titleMedium)
            Spacer(modifier = Modifier.padding(vertical = 4.dp))

            state.lineItems.forEach { line ->
                LineItemRow(
                    line = line,
                    inventoryItems = inventoryItems,
                    onDescriptionChange = { v -> viewModel.updateLine(line.key) { it.copy(description = v, itemId = null) } },
                    onQuantityChange = { v -> viewModel.updateLine(line.key) { it.copy(quantity = v) } },
                    onPriceChange = { v -> viewModel.updateLine(line.key) { it.copy(unitPrice = v) } },
                    onPickItem = { item -> viewModel.pickInventoryItem(line.key, item) },
                    onRemove = { viewModel.removeLine(line.key) }
                )
                Spacer(modifier = Modifier.padding(vertical = 4.dp))
            }

            OutlinedButton(onClick = { viewModel.addLine() }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Filled.Add, contentDescription = null)
                Spacer(modifier = Modifier.width(6.dp))
                Text("Add Line")
            }

            Spacer(modifier = Modifier.padding(vertical = 14.dp))
            OutlinedTextField(
                value = if (state.taxRatePercent == 0.0) "" else state.taxRatePercent.toString(),
                onValueChange = { v -> viewModel.setTaxRate(v.toDoubleOrNull() ?: 0.0) },
                label = { Text("Tax Rate (%)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 8.dp))
            OutlinedTextField(
                value = state.notes,
                onValueChange = { v -> viewModel.setNotes(v) },
                label = { Text("Notes") },
                modifier = Modifier.fillMaxWidth()
            )

            Spacer(modifier = Modifier.padding(vertical = 14.dp))
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                Column(modifier = Modifier.padding(16.dp)) {
                    TotalsRow("Subtotal", formatMoney(state.subtotal))
                    if (state.taxRatePercent > 0) TotalsRow("Tax", formatMoney(state.taxAmount))
                    Divider(modifier = Modifier.padding(vertical = 6.dp))
                    TotalsRow("Total", formatMoney(state.total), emphasize = true)
                }
            }

            Spacer(modifier = Modifier.padding(vertical = 16.dp))
            Button(
                onClick = { viewModel.save() },
                modifier = Modifier.fillMaxWidth(),
                enabled = state.customerId != null && state.lineItems.any { it.description.isNotBlank() }
            ) {
                Text("Save Quotation")
            }
            Spacer(modifier = Modifier.padding(vertical = 24.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LineItemRow(
    line: LineItemDraft,
    inventoryItems: List<Item>,
    onDescriptionChange: (String) -> Unit,
    onQuantityChange: (Double) -> Unit,
    onPriceChange: (Double) -> Unit,
    onPickItem: (Item) -> Unit,
    onRemove: () -> Unit
) {
    var itemMenuExpanded by remember { mutableStateOf(false) }

    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), elevation = CardDefaults.cardElevation(1.dp)) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                OutlinedTextField(
                    value = line.description,
                    onValueChange = onDescriptionChange,
                    label = { Text("Description") },
                    modifier = Modifier.weight(1f)
                )
                Box {
                    IconButton(onClick = { itemMenuExpanded = true }) {
                        Icon(Icons.Filled.Inventory2, contentDescription = "Pick from inventory")
                    }
                    DropdownMenu(expanded = itemMenuExpanded, onDismissRequest = { itemMenuExpanded = false }) {
                        if (inventoryItems.isEmpty()) {
                            DropdownMenuItem(text = { Text("No inventory items yet") }, onClick = {}, enabled = false)
                        }
                        inventoryItems.forEach { item ->
                            DropdownMenuItem(
                                text = { Text("${item.name} · ${formatMoney(item.unitPrice)}") },
                                onClick = {
                                    onPickItem(item)
                                    itemMenuExpanded = false
                                }
                            )
                        }
                    }
                }
                IconButton(onClick = onRemove) {
                    Icon(Icons.Filled.Delete, contentDescription = "Remove line")
                }
            }
            Row(modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = if (line.quantity == 0.0) "" else line.quantity.toString(),
                    onValueChange = { v -> onQuantityChange(v.toDoubleOrNull() ?: 0.0) },
                    label = { Text("Qty") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(8.dp))
                OutlinedTextField(
                    value = if (line.unitPrice == 0.0) "" else line.unitPrice.toString(),
                    onValueChange = { v -> onPriceChange(v.toDoubleOrNull() ?: 0.0) },
                    label = { Text("Unit Price") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
            }
            Text(
                "Line Total: ${formatMoney(line.lineTotal)}",
                style = MaterialTheme.typography.labelLarge,
                modifier = Modifier.padding(top = 4.dp)
            )
        }
    }
}

@Composable
private fun TotalsRow(label: String, value: String, emphasize: Boolean = false) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            label,
            style = if (emphasize) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium,
            fontWeight = if (emphasize) FontWeight.Bold else FontWeight.Normal
        )
        Text(
            value,
            style = if (emphasize) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium,
            fontWeight = if (emphasize) FontWeight.Bold else FontWeight.Normal,
            color = if (emphasize) FoxOrange else MaterialTheme.colorScheme.onSurface
        )
    }
}
