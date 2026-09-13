package com.foxmotorspares.app.ui.items

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.data.entity.ItemCategory
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.FoxTopBar
import androidx.compose.foundation.layout.weight

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ItemEditScreen(
    repository: FoxRepository,
    itemId: Long,
    onBack: () -> Unit
) {
    val viewModel: ItemEditViewModel = viewModel(factory = SimpleViewModelFactory { ItemEditViewModel(repository, itemId) })
    val item by viewModel.item.collectAsStateWithLifecycle()
    val saved by viewModel.saved.collectAsStateWithLifecycle()
    var categoryExpanded by remember { mutableStateOf(false) }

    LaunchedEffect(saved) { if (saved) onBack() }

    Scaffold(
        topBar = { FoxTopBar(title = if (itemId == 0L) "New Item" else "Edit Item", onBack = onBack) }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .padding(20.dp)
                .verticalScroll(rememberScrollState())
        ) {
            OutlinedTextField(
                value = item.name,
                onValueChange = { v -> viewModel.update { it.copy(name = v) } },
                label = { Text("Item Name *") },
                placeholder = { Text("e.g. Toyota 2TR Engine") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))

            ExposedDropdownMenuBox(
                expanded = categoryExpanded,
                onExpandedChange = { categoryExpanded = it }
            ) {
                OutlinedTextField(
                    value = item.category.name.replace('_', ' '),
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Category") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = categoryExpanded) },
                    modifier = Modifier
                        .menuAnchor()
                        .fillMaxWidth()
                )
                androidx.compose.material3.ExposedDropdownMenu(
                    expanded = categoryExpanded,
                    onDismissRequest = { categoryExpanded = false }
                ) {
                    ItemCategory.entries.forEach { category ->
                        DropdownMenuItem(
                            text = { Text(category.name.replace('_', ' ')) },
                            onClick = {
                                viewModel.update { it.copy(category = category) }
                                categoryExpanded = false
                            }
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = item.partNumber,
                onValueChange = { v -> viewModel.update { it.copy(partNumber = v) } },
                label = { Text("Part Number") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))

            Row(modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = if (item.unitPrice == 0.0) "" else item.unitPrice.toString(),
                    onValueChange = { v -> viewModel.update { it.copy(unitPrice = v.toDoubleOrNull() ?: 0.0) } },
                    label = { Text("Unit Price") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(12.dp))
                OutlinedTextField(
                    value = if (item.quantityInStock == 0) "" else item.quantityInStock.toString(),
                    onValueChange = { v -> viewModel.update { it.copy(quantityInStock = v.toIntOrNull() ?: 0) } },
                    label = { Text("Stock Qty") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
            }
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = item.unit,
                onValueChange = { v -> viewModel.update { it.copy(unit = v) } },
                label = { Text("Unit (each, set, litre...)") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = if (item.lowStockThreshold == 0) "" else item.lowStockThreshold.toString(),
                onValueChange = { v -> viewModel.update { it.copy(lowStockThreshold = v.toIntOrNull() ?: 0) } },
                label = { Text("Low Stock Alert Threshold") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = item.notes,
                onValueChange = { v -> viewModel.update { it.copy(notes = v) } },
                label = { Text("Notes") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 12.dp))
            Button(
                onClick = { viewModel.save() },
                modifier = Modifier.fillMaxWidth(),
                enabled = item.name.isNotBlank()
            ) {
                Text("Save Item")
            }
        }
    }
}
