package com.foxmotorspares.app.ui.quotations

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
import com.foxmotorspares.app.data.entity.QuotationStatus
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
import com.foxmotorspares.app.util.formatDate
import com.foxmotorspares.app.util.formatMoney
import androidx.compose.foundation.layout.weight

@Composable
fun QuotationsListScreen(
    repository: FoxRepository,
    onBack: () -> Unit,
    onNewQuotation: () -> Unit,
    onOpenQuotation: (Long) -> Unit
) {
    val viewModel: QuotationsListViewModel = viewModel(factory = SimpleViewModelFactory { QuotationsListViewModel(repository) })
    val rows by viewModel.rows.collectAsStateWithLifecycle()

    Scaffold(
        topBar = { FoxTopBar(title = "Quotations", onBack = onBack) },
        floatingActionButton = { FoxFab(onClick = onNewQuotation) }
    ) { padding ->
        if (rows.isEmpty()) {
            Column(modifier = Modifier.padding(padding)) {
                EmptyState("No quotations yet.", "New Quotation", onNewQuotation)
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentPadding = PaddingValues(bottom = 80.dp)
            ) {
                items(rows, key = { it.data.quotation.id }) { row ->
                    val q = row.data.quotation
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenQuotation(q.id) }
                            .padding(horizontal = 20.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(q.quoteNumber, style = MaterialTheme.typography.titleMedium)
                            Text(row.customerName, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(formatDate(q.dateCreated), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(formatMoney(q.total), style = MaterialTheme.typography.titleMedium, color = FoxOrange)
                            StatusChip(label = q.status.name, color = statusColor(q.status))
                        }
                    }
                    Divider()
                }
            }
        }
    }
}

private fun statusColor(status: QuotationStatus) = when (status) {
    QuotationStatus.DRAFT -> FoxSilver
    QuotationStatus.SENT -> FoxOrange
    QuotationStatus.ACCEPTED -> FoxSuccess
    QuotationStatus.REJECTED -> FoxError
    QuotationStatus.CONVERTED -> FoxSuccess
}
