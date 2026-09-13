package com.foxmotorspares.app.ui.customers

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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

@Composable
fun CustomersListScreen(
    repository: FoxRepository,
    onBack: () -> Unit,
    onAddCustomer: () -> Unit,
    onOpenCustomer: (Long) -> Unit
) {
    val viewModel: CustomersListViewModel = viewModel(factory = SimpleViewModelFactory { CustomersListViewModel(repository) })
    val customers by viewModel.customers.collectAsStateWithLifecycle()

    Scaffold(
        topBar = { FoxTopBar(title = "Customers", onBack = onBack) },
        floatingActionButton = { FoxFab(onClick = onAddCustomer) }
    ) { padding ->
        if (customers.isEmpty()) {
            Column(modifier = Modifier.padding(padding)) {
                EmptyState("No customers yet.", "Add Customer", onAddCustomer)
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(bottom = 80.dp)
            ) {
                items(customers, key = { it.id }) { customer ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenCustomer(customer.id) }
                            .padding(horizontal = 20.dp, vertical = 14.dp)
                    ) {
                        Text(customer.name, style = MaterialTheme.typography.titleMedium)
                        if (customer.phone.isNotBlank()) {
                            Text(customer.phone, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    Divider()
                }
            }
        }
    }
}
