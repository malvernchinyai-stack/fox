package com.foxmotorspares.app.ui.invoices

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Divider
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.data.entity.InvoiceStatus
import com.foxmotorspares.app.pdf.PdfGenerator
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.FoxTopBar
import com.foxmotorspares.app.ui.components.StatusChip
import com.foxmotorspares.app.ui.theme.FoxError
import com.foxmotorspares.app.ui.theme.FoxOrange
import com.foxmotorspares.app.ui.theme.FoxSilver
import com.foxmotorspares.app.ui.theme.FoxSuccess
import com.foxmotorspares.app.ui.theme.FoxWarning
import com.foxmotorspares.app.util.formatDate
import com.foxmotorspares.app.util.formatMoney
import com.foxmotorspares.app.util.formatQuantity
import androidx.compose.foundation.layout.weight

@Composable
fun InvoiceDetailScreen(
    repository: FoxRepository,
    invoiceId: Long,
    onBack: () -> Unit,
    onEdit: (Long) -> Unit
) {
    val viewModel: InvoiceDetailViewModel = viewModel(
        factory = SimpleViewModelFactory { InvoiceDetailViewModel(repository, invoiceId) }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var statusMenuExpanded by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var showPaymentDialog by remember { mutableStateOf(false) }

    LaunchedEffect(state.deleted) { if (state.deleted) onBack() }

    val invoice = state.invoice
    val customer = state.customer

    Scaffold(
        topBar = {
            FoxTopBar(
                title = invoice?.invoice?.invoiceNumber ?: "Invoice",
                onBack = onBack,
                actions = {
                    if (invoice != null && customer != null) {
                        IconButton(onClick = {
                            val file = PdfGenerator.generateInvoicePdf(context, state.settings, customer, invoice)
                            val uri = PdfGenerator.shareUriFor(context, file)
                            val intent = Intent(Intent.ACTION_SEND).apply {
                                type = "application/pdf"
                                putExtra(Intent.EXTRA_STREAM, uri)
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                            context.startActivity(Intent.createChooser(intent, "Share Invoice"))
                        }) {
                            Icon(Icons.Filled.Share, contentDescription = "Share PDF")
                        }
                    }
                    IconButton(onClick = { onEdit(invoiceId) }) {
                        Icon(Icons.Filled.Edit, contentDescription = "Edit")
                    }
                    IconButton(onClick = { showDeleteConfirm = true }) {
                        Icon(Icons.Filled.Delete, contentDescription = "Delete")
                    }
                }
            )
        }
    ) { padding ->
        if (invoice == null || customer == null) {
            Column(modifier = Modifier.padding(padding).padding(20.dp)) { Text("Loading…") }
            return@Scaffold
        }

        val balanceDue = invoice.invoice.total - invoice.invoice.amountPaid

        Column(
            modifier = Modifier
                .padding(padding)
                .padding(20.dp)
                .verticalScroll(rememberScrollState())
        ) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column {
                    Text(customer.name, style = MaterialTheme.typography.titleLarge)
                    Text(formatDate(invoice.invoice.dateCreated), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Due ${formatDate(invoice.invoice.dueDate)}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                StatusChip(label = invoice.invoice.status.name.replace('_', ' '), color = statusColorForInvoiceDetail(invoice.invoice.status))
            }

            Spacer(modifier = Modifier.padding(vertical = 12.dp))
            Text("Items", style = MaterialTheme.typography.titleMedium)
            Spacer(modifier = Modifier.padding(vertical = 4.dp))
            invoice.lineItems.sortedBy { it.sortOrder }.forEach { line ->
                Row(modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(line.description, style = MaterialTheme.typography.bodyLarge)
                        Text("${formatQuantity(line.quantity)} × ${formatMoney(line.unitPrice)}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    }
                    Text(formatMoney(line.lineTotal), style = MaterialTheme.typography.bodyLarge)
                }
                Divider()
            }

            Spacer(modifier = Modifier.padding(vertical = 12.dp))
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                Column(modifier = Modifier.padding(16.dp)) {
                    TotalRowInvDetail("Subtotal", formatMoney(invoice.invoice.subtotal))
                    if (invoice.invoice.taxRatePercent > 0) TotalRowInvDetail("Tax (${invoice.invoice.taxRatePercent}%)", formatMoney(invoice.invoice.taxAmount))
                    Divider(modifier = Modifier.padding(vertical = 6.dp))
                    TotalRowInvDetail("Total", formatMoney(invoice.invoice.total), emphasize = true)
                    TotalRowInvDetail("Amount Paid", formatMoney(invoice.invoice.amountPaid))
                    TotalRowInvDetail("Balance Due", formatMoney(balanceDue), emphasize = true)
                }
            }

            if (invoice.invoice.notes.isNotBlank()) {
                Spacer(modifier = Modifier.padding(vertical = 12.dp))
                Text("Notes", style = MaterialTheme.typography.titleMedium)
                Text(invoice.invoice.notes, modifier = Modifier.padding(top = 4.dp))
            }

            Spacer(modifier = Modifier.padding(vertical = 16.dp))

            Row(modifier = Modifier.fillMaxWidth()) {
                Box(modifier = Modifier.weight(1f)) {
                    OutlinedButton(onClick = { statusMenuExpanded = true }, modifier = Modifier.fillMaxWidth()) { Text("Change Status") }
                    DropdownMenu(expanded = statusMenuExpanded, onDismissRequest = { statusMenuExpanded = false }) {
                        InvoiceStatus.entries.forEach { status ->
                            DropdownMenuItem(text = { Text(status.name.replace('_', ' ')) }, onClick = {
                                viewModel.updateStatus(status)
                                statusMenuExpanded = false
                            })
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.padding(vertical = 8.dp))
            if (balanceDue > 0.0) {
                Button(onClick = { showPaymentDialog = true }, modifier = Modifier.fillMaxWidth()) {
                    Text("Record Payment")
                }
            } else {
                Text("Invoice fully paid.", color = FoxSuccess, modifier = Modifier.padding(vertical = 8.dp))
            }
            Spacer(modifier = Modifier.padding(vertical = 24.dp))
        }
    }

    if (showPaymentDialog && invoice != null) {
        var amountText by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showPaymentDialog = false },
            title = { Text("Record Payment") },
            text = {
                OutlinedTextField(
                    value = amountText,
                    onValueChange = { amountText = it },
                    label = { Text("Amount") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    amountText.toDoubleOrNull()?.let { viewModel.recordPayment(it) }
                    showPaymentDialog = false
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showPaymentDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete Invoice?") },
            text = { Text("This cannot be undone.") },
            confirmButton = {
                TextButton(onClick = {
                    showDeleteConfirm = false
                    viewModel.delete()
                }) { Text("Delete") }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun TotalRowInvDetail(label: String, value: String, emphasize: Boolean = false) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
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

private fun statusColorForInvoiceDetail(status: InvoiceStatus) = when (status) {
    InvoiceStatus.UNPAID -> FoxWarning
    InvoiceStatus.PARTIALLY_PAID -> FoxOrange
    InvoiceStatus.PAID -> FoxSuccess
    InvoiceStatus.OVERDUE -> FoxError
    InvoiceStatus.CANCELLED -> FoxSilver
}
