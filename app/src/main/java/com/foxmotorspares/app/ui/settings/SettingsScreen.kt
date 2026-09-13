package com.foxmotorspares.app.ui.settings

import android.widget.Toast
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.SimpleViewModelFactory
import com.foxmotorspares.app.ui.components.BrandHeader
import com.foxmotorspares.app.ui.components.FoxTopBar
import androidx.compose.foundation.layout.weight

@Composable
fun SettingsScreen(
    repository: FoxRepository,
    onBack: () -> Unit
) {
    val viewModel: SettingsViewModel = viewModel(factory = SimpleViewModelFactory { SettingsViewModel(repository) })
    val settings by viewModel.settings.collectAsStateWithLifecycle()
    val savedTick by viewModel.savedTick.collectAsStateWithLifecycle()
    val context = LocalContext.current

    LaunchedEffect(savedTick) {
        if (savedTick > 0) Toast.makeText(context, "Settings saved", Toast.LENGTH_SHORT).show()
    }

    Scaffold(topBar = { FoxTopBar(title = "Company Settings", onBack = onBack) }) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .padding(20.dp)
                .verticalScroll(rememberScrollState())
        ) {
            BrandHeader()
            Spacer(modifier = Modifier.padding(vertical = 8.dp))

            OutlinedTextField(
                value = settings.companyName,
                onValueChange = { v -> viewModel.update { it.copy(companyName = v) } },
                label = { Text("Company Name") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = settings.phone,
                onValueChange = { v -> viewModel.update { it.copy(phone = v) } },
                label = { Text("Phone") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = settings.email,
                onValueChange = { v -> viewModel.update { it.copy(email = v) } },
                label = { Text("Email") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = settings.address,
                onValueChange = { v -> viewModel.update { it.copy(address = v) } },
                label = { Text("Address") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = settings.currencySymbol,
                onValueChange = { v -> viewModel.update { it.copy(currencySymbol = v) } },
                label = { Text("Currency Symbol") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            OutlinedTextField(
                value = if (settings.defaultTaxRatePercent == 0.0) "" else settings.defaultTaxRatePercent.toString(),
                onValueChange = { v -> viewModel.update { it.copy(defaultTaxRatePercent = v.toDoubleOrNull() ?: 0.0) } },
                label = { Text("Default Tax Rate (%)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.padding(vertical = 6.dp))
            Row(modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = if (settings.quotationValidityDays == 0) "" else settings.quotationValidityDays.toString(),
                    onValueChange = { v -> viewModel.update { it.copy(quotationValidityDays = v.toIntOrNull() ?: 0) } },
                    label = { Text("Quote Valid (days)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(12.dp))
                OutlinedTextField(
                    value = if (settings.invoiceDueDays == 0) "" else settings.invoiceDueDays.toString(),
                    onValueChange = { v -> viewModel.update { it.copy(invoiceDueDays = v.toIntOrNull() ?: 0) } },
                    label = { Text("Invoice Due (days)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
            }
            Spacer(modifier = Modifier.padding(vertical = 16.dp))
            Button(onClick = { viewModel.save() }, modifier = Modifier.fillMaxWidth()) {
                Text("Save Settings")
            }
            Spacer(modifier = Modifier.padding(vertical = 8.dp))
            Text(
                "Fox Motor Spares runs fully offline — all data stays on this device.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.padding(vertical = 24.dp))
        }
    }
}
