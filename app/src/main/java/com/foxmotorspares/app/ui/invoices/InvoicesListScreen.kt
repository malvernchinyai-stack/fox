package com.foxmotorspares.app.ui.invoices

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Divider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.data.entity.InvoiceStatus
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.EmptyState
import com.foxmotorspares.app.ui.components.FoxFab
import com.foxmotorspares.app.ui.components.FoxTopBar
import com.foxmotorspares.app.ui.components.StatusChip
import com.foxmotorspares.app.ui.theme.FoxError
import com.foxmotorspares.app.ui.theme.FoxOrange
import com.foxmotorspares.app.ui.theme.FoxSilver
import com.foxmotorspares.app.ui.theme.FoxSuccess
import com.foxmotorspares.app.ui.theme.FoxWarning
import com.foxmotorspares.app.util.formatDate
import com.foxmotorspares.app.util.formatMoney
import androidx.compose.foundation.layout.weight

@Composable
fun InvoicesListScreen(
    repository: FoxRepository,
    onBack: () -> Unit,
    onNewInvoice: () -> Unit,
    onOpenInvoice: (Long) -> Unit
) {
    val viewModel: InvoicesListViewModel = viewModel(factory = SimpleViewModelFactory { InvoicesListViewModel(repository) })
    val rows by viewModel.rows.collectAsStateWithLifecycle()

    Scaffold(
        topBar = { FoxTopBar(title = "Invoices", onBack = onBack) },
        floatingActionButton = { FoxFab(onClick = onNewInvoice) }
    ) { padding ->
        if (rows.isEmpty()) {
            Column(modifier = Modifier.padding(padding)) {
                EmptyState("No invoices yet.", "New Invoice", onNewInvoice)
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentPadding = PaddingValues(bottom = 80.dp)
            ) {
                items(rows, key = { it.data.invoice.id }) { row ->
                    val inv = row.data.invoice
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenInvoice(inv.id) }
                            .padding(horizontal = 20.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(inv.invoiceNumber, style = MaterialTheme.typography.titleMedium)
                            Text(row.customerName, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(formatDate(inv.dateCreated), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(formatMoney(inv.total), style = MaterialTheme.typography.titleMedium, color = FoxOrange)
                            StatusChip(label = inv.status.name.replace('_', ' '), color = statusColorForInvoice(inv.status))
                        }
                    }
                    Divider()
                }
            }
        }
    }
}

private fun statusColorForInvoice(status: InvoiceStatus) = when (status) {
    InvoiceStatus.UNPAID -> FoxWarning
    InvoiceStatus.PARTIALLY_PAID -> FoxOrange
    InvoiceStatus.PAID -> FoxSuccess
    InvoiceStatus.OVERDUE -> FoxError
    InvoiceStatus.CANCELLED -> FoxSilver
}
