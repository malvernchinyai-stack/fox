package com.foxmotorspares.app.ui.quotations

import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.data.entity.QuotationStatus
import com.foxmotorspares.app.pdf.PdfGenerator
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.FoxTopBar
import com.foxmotorspares.app.ui.components.StatusChip
import com.foxmotorspares.app.ui.theme.FoxError
import com.foxmotorspares.app.ui.theme.FoxOrange
import com.foxmotorspares.app.ui.theme.FoxSilver
import com.foxmotorspares.app.ui.theme.FoxSuccess
import com.foxmotorspares.app.util.formatDate
import com.foxmotorspares.app.util.formatMoney
import com.foxmotorspares.app.util.formatQuantity
import androidx.compose.foundation.layout.weight

@Composable
fun QuotationDetailScreen(
    repository: FoxRepository,
    quotationId: Long,
    onBack: () -> Unit,
    onEdit: (Long) -> Unit,
    onOpenInvoice: (Long) -> Unit
) {
    val viewModel: QuotationDetailViewModel = viewModel(
        factory = SimpleViewModelFactory { QuotationDetailViewModel(repository, quotationId) }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var statusMenuExpanded by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(state.deleted) { if (state.deleted) onBack() }
    LaunchedEffect(state.convertedInvoiceId) {
        state.convertedInvoiceId?.let { onOpenInvoice(it) }
    }

    val quotation = state.quotation
    val customer = state.customer

    Scaffold(
        topBar = {
            FoxTopBar(
                title = quotation?.quotation?.quoteNumber ?: "Quotation",
                onBack = onBack,
                actions = {
                    if (quotation != null && customer != null) {
                        IconButton(onClick = {
                            val file = PdfGenerator.generateQuotationPdf(context, state.settings, customer, quotation)
                            val uri = PdfGenerator.shareUriFor(context, file)
                            val intent = Intent(Intent.ACTION_SEND).apply {
                                type = "application/pdf"
                                putExtra(Intent.EXTRA_STREAM, uri)
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                            context.startActivity(Intent.createChooser(intent, "Share Quotation"))
                        }) {
                            Icon(Icons.Filled.Share, contentDescription = "Share PDF")
                        }
                    }
                    IconButton(onClick = { onEdit(quotationId) }) {
                        Icon(Icons.Filled.Edit, contentDescription = "Edit")
                    }
                    IconButton(onClick = { showDeleteConfirm = true }) {
                        Icon(Icons.Filled.Delete, contentDescription = "Delete")
                    }
                }
            )
        }
    ) { padding ->
        if (quotation == null || customer == null) {
            Column(modifier = Modifier.padding(padding).padding(20.dp)) {
                Text("Loading…")
            }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .padding(padding)
                .padding(20.dp)
                .verticalScroll(rememberScrollState())
        ) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column {
                    Text(customer.name, style = MaterialTheme.typography.titleLarge)
                    Text(formatDate(quotation.quotation.dateCreated), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Box2 {
                    StatusChip(label = quotation.quotation.status.name, color = statusColorFor(quotation.quotation.status))
                }
            }

            Spacer(modifier = Modifier.padding(vertical = 12.dp))
            Text("Items", style = MaterialTheme.typography.titleMedium)
            Spacer(modifier = Modifier.padding(vertical = 4.dp))
            quotation.lineItems.sortedBy { it.sortOrder }.forEach { line ->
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
                    TotalRow2("Subtotal", formatMoney(quotation.quotation.subtotal))
                    if (quotation.quotation.taxRatePercent > 0) TotalRow2("Tax (${quotation.quotation.taxRatePercent}%)", formatMoney(quotation.quotation.taxAmount))
                    Divider(modifier = Modifier.padding(vertical = 6.dp))
                    TotalRow2("Total", formatMoney(quotation.quotation.total), emphasize = true)
                }
            }

            if (quotation.quotation.notes.isNotBlank()) {
                Spacer(modifier = Modifier.padding(vertical = 12.dp))
                Text("Notes", style = MaterialTheme.typography.titleMedium)
                Text(quotation.quotation.notes, modifier = Modifier.padding(top = 4.dp))
            }

            Spacer(modifier = Modifier.padding(vertical = 16.dp))

            Row(modifier = Modifier.fillMaxWidth()) {
                Box2(modifier = Modifier) {
                    OutlinedButton(onClick = { statusMenuExpanded = true }) { Text("Change Status") }
                    DropdownMenu(expanded = statusMenuExpanded, onDismissRequest = { statusMenuExpanded = false }) {
                        QuotationStatus.entries.forEach { status ->
                            DropdownMenuItem(text = { Text(status.name) }, onClick = {
                                viewModel.updateStatus(status)
                                statusMenuExpanded = false
                            })
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.padding(vertical = 8.dp))
            if (quotation.quotation.status != QuotationStatus.CONVERTED) {
                Button(onClick = { viewModel.convertToInvoice() }, modifier = Modifier.fillMaxWidth()) {
                    Text("Convert to Invoice")
                }
            } else {
                Text(
                    "This quotation has been converted to an invoice.",
                    color = FoxSuccess,
                    modifier = Modifier.padding(vertical = 8.dp)
                )
            }
            Spacer(modifier = Modifier.padding(vertical = 24.dp))
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete Quotation?") },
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
private fun Box2(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    androidx.compose.foundation.layout.Box(modifier = modifier) { content() }
}

@Composable
private fun TotalRow2(label: String, value: String, emphasize: Boolean = false) {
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

private fun statusColorFor(status: QuotationStatus) = when (status) {
    QuotationStatus.DRAFT -> FoxSilver
    QuotationStatus.SENT -> FoxOrange
    QuotationStatus.ACCEPTED -> FoxSuccess
    QuotationStatus.REJECTED -> FoxError
    QuotationStatus.CONVERTED -> FoxSuccess
}
