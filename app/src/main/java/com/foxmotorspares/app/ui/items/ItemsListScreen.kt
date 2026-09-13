package com.foxmotorspares.app.ui.items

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
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.EmptyState
import com.foxmotorspares.app.ui.components.FoxFab
import com.foxmotorspares.app.ui.components.FoxTopBar
import com.foxmotorspares.app.ui.components.StatusChip
import com.foxmotorspares.app.ui.theme.FoxError
import com.foxmotorspares.app.ui.theme.FoxSuccess
import com.foxmotorspares.app.util.formatMoney
import androidx.compose.foundation.layout.weight

@Composable
fun ItemsListScreen(
    repository: FoxRepository,
    onBack: () -> Unit,
    onAddItem: () -> Unit,
    onOpenItem: (Long) -> Unit
) {
    val viewModel: ItemsListViewModel = viewModel(factory = SimpleViewModelFactory { ItemsListViewModel(repository) })
    val items by viewModel.items.collectAsStateWithLifecycle()

    Scaffold(
        topBar = { FoxTopBar(title = "Inventory", onBack = onBack) },
        floatingActionButton = { FoxFab(onClick = onAddItem) }
    ) { padding ->
        if (items.isEmpty()) {
            Column(modifier = Modifier.padding(padding)) {
                EmptyState("No items yet.", "Add Item", onAddItem)
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(bottom = 80.dp)
            ) {
                items(items, key = { it.id }) { item ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenItem(item.id) }
                            .padding(horizontal = 20.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f, fill = true)) {
                            Text(item.name, style = MaterialTheme.typography.titleMedium)
                            Text(
                                item.category.name.replace('_', ' '),
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Column(horizontalAlignment = androidx.compose.ui.Alignment.End) {
                            Text(formatMoney(item.unitPrice), style = MaterialTheme.typography.titleMedium)
                            StatusChip(
                                label = "Stock: ${item.quantityInStock}",
                                color = if (item.quantityInStock <= item.lowStockThreshold) FoxError else FoxSuccess
                            )
                        }
                    }
                    Divider()
                }
            }
        }
    }
}
