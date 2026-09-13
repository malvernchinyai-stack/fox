package com.foxmotorspares.app.ui.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.weight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.BrandHeader
import com.foxmotorspares.app.ui.theme.FoxOrange
import com.foxmotorspares.app.ui.theme.FoxSilver
import com.foxmotorspares.app.ui.theme.FoxSuccess
import com.foxmotorspares.app.ui.theme.FoxWarning
import com.foxmotorspares.app.util.formatMoney

@Composable
fun DashboardScreen(
    repository: FoxRepository,
    onOpenQuotations: () -> Unit,
    onOpenInvoices: () -> Unit,
    onOpenCustomers: () -> Unit,
    onOpenItems: () -> Unit,
    onOpenSettings: () -> Unit,
    onNewQuotation: () -> Unit,
    onNewInvoice: () -> Unit
) {
    val viewModel: DashboardViewModel = viewModel(factory = SimpleViewModelFactory { DashboardViewModel(repository) })
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    Scaffold { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(bottom = 32.dp)
        ) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    BrandHeader()
                    Icon(
                        Icons.Filled.Settings,
                        contentDescription = "Settings",
                        modifier = Modifier
                            .padding(end = 20.dp)
                            .clickable(onClick = onOpenSettings),
                        tint = FoxSilver
                    )
                }
            }
            item {
                Text(
                    state.companySettings.companyName,
                    modifier = Modifier.padding(horizontal = 20.dp),
                    style = MaterialTheme.typography.headlineMedium
                )
                Text(
                    state.companySettings.address,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(16.dp))
            }

            item {
                Row(modifier = Modifier.padding(horizontal = 20.dp)) {
                    StatCard(
                        modifier = Modifier.weight(1f),
                        label = "Outstanding",
                        value = formatMoney(state.totalOutstanding, state.companySettings.currencySymbol),
                        color = FoxOrange
                    )
                    Spacer(modifier = Modifier.padding(end = 12.dp))
                    StatCard(
                        modifier = Modifier.weight(1f),
                        label = "Unpaid Invoices",
                        value = state.unpaidInvoiceCount.toString(),
                        color = FoxWarning
                    )
                }
                Row(modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp)) {
                    StatCard(
                        modifier = Modifier.weight(1f),
                        label = "Quotations",
                        value = state.quotationCount.toString(),
                        color = FoxSilver
                    )
                    Spacer(modifier = Modifier.padding(end = 12.dp))
                    StatCard(
                        modifier = Modifier.weight(1f),
                        label = "Low Stock Items",
                        value = state.lowStockCount.toString(),
                        color = if (state.lowStockCount > 0) MaterialTheme.colorScheme.error else FoxSuccess
                    )
                }
            }

            item {
                Text(
                    "Quick Actions",
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp),
                    style = MaterialTheme.typography.titleMedium
                )
            }
            item {
                Row(modifier = Modifier.padding(horizontal = 20.dp)) {
                    ActionButton(Modifier.weight(1f), "New Quotation", Icons.Filled.Description, onNewQuotation)
                    Spacer(modifier = Modifier.padding(end = 12.dp))
                    ActionButton(Modifier.weight(1f), "New Invoice", Icons.Filled.Receipt, onNewInvoice)
                }
            }

            item {
                Text(
                    "Manage",
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp),
                    style = MaterialTheme.typography.titleMedium
                )
            }
            val menu = listOf(
                Triple("Quotations", Icons.Filled.Description, onOpenQuotations),
                Triple("Invoices", Icons.Filled.Receipt, onOpenInvoices),
                Triple("Customers", Icons.Filled.People, onOpenCustomers),
                Triple("Inventory", Icons.Filled.Inventory2, onOpenItems)
            )
            items(menu) { (label, icon, onClick) ->
                MenuRow(label, icon, onClick)
            }
        }
    }
}

@Composable
private fun StatCard(modifier: Modifier = Modifier, label: String, value: String, color: Color) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(value, style = MaterialTheme.typography.titleLarge, color = color, fontWeight = FontWeight.Bold)
            Spacer(modifier = Modifier.height(4.dp))
            Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun ActionButton(modifier: Modifier = Modifier, label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, onClick: () -> Unit) {
    Card(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(icon, contentDescription = label, tint = MaterialTheme.colorScheme.onPrimary)
            Spacer(modifier = Modifier.height(6.dp))
            Text(label, color = MaterialTheme.colorScheme.onPrimary, style = MaterialTheme.typography.labelLarge)
        }
    }
}

@Composable
private fun MenuRow(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = FoxOrange)
        Spacer(modifier = Modifier.padding(start = 12.dp))
        Text(label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
    }
}
