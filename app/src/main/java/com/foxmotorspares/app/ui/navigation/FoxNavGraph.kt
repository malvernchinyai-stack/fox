package com.foxmotorspares.app.ui.navigation

import androidx.compose.runtime.Composable
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.navArgument
import com.foxmotorspares.app.repository.FoxRepository
import com.foxmotorspares.app.ui.customers.CustomerEditScreen
import com.foxmotorspares.app.ui.customers.CustomersListScreen
import com.foxmotorspares.app.ui.dashboard.DashboardScreen
import com.foxmotorspares.app.ui.invoices.InvoiceDetailScreen
import com.foxmotorspares.app.ui.invoices.InvoiceEditScreen
import com.foxmotorspares.app.ui.invoices.InvoicesListScreen
import com.foxmotorspares.app.ui.items.ItemEditScreen
import com.foxmotorspares.app.ui.items.ItemsListScreen
import com.foxmotorspares.app.ui.quotations.QuotationDetailScreen
import com.foxmotorspares.app.ui.quotations.QuotationEditScreen
import com.foxmotorspares.app.ui.quotations.QuotationsListScreen
import com.foxmotorspares.app.ui.settings.SettingsScreen

object Routes {
    const val DASHBOARD = "dashboard"
    const val CUSTOMERS = "customers"
    const val CUSTOMER_EDIT = "customer_edit/{customerId}"
    const val ITEMS = "items"
    const val ITEM_EDIT = "item_edit/{itemId}"
    const val QUOTATIONS = "quotations"
    const val QUOTATION_EDIT = "quotation_edit/{quotationId}"
    const val QUOTATION_DETAIL = "quotation_detail/{quotationId}"
    const val INVOICES = "invoices"
    const val INVOICE_EDIT = "invoice_edit/{invoiceId}"
    const val INVOICE_DETAIL = "invoice_detail/{invoiceId}"
    const val SETTINGS = "settings"

    fun customerEdit(id: Long) = "customer_edit/$id"
    fun itemEdit(id: Long) = "item_edit/$id"
    fun quotationEdit(id: Long) = "quotation_edit/$id"
    fun quotationDetail(id: Long) = "quotation_detail/$id"
    fun invoiceEdit(id: Long) = "invoice_edit/$id"
    fun invoiceDetail(id: Long) = "invoice_detail/$id"
}

@Composable
fun FoxNavGraph(navController: NavHostController, repository: FoxRepository) {
    NavHost(navController = navController, startDestination = Routes.DASHBOARD) {

        composable(Routes.DASHBOARD) {
            DashboardScreen(
                repository = repository,
                onOpenQuotations = { navController.navigate(Routes.QUOTATIONS) },
                onOpenInvoices = { navController.navigate(Routes.INVOICES) },
                onOpenCustomers = { navController.navigate(Routes.CUSTOMERS) },
                onOpenItems = { navController.navigate(Routes.ITEMS) },
                onOpenSettings = { navController.navigate(Routes.SETTINGS) },
                onNewQuotation = { navController.navigate(Routes.quotationEdit(0)) },
                onNewInvoice = { navController.navigate(Routes.invoiceEdit(0)) }
            )
        }

        composable(Routes.CUSTOMERS) {
            CustomersListScreen(
                repository = repository,
                onBack = { navController.popBackStack() },
                onAddCustomer = { navController.navigate(Routes.customerEdit(0)) },
                onOpenCustomer = { id -> navController.navigate(Routes.customerEdit(id)) }
            )
        }
        composable(
            Routes.CUSTOMER_EDIT,
            arguments = listOf(navArgument("customerId") { type = NavType.LongType })
        ) { backStackEntry ->
            val customerId = backStackEntry.arguments?.getLong("customerId") ?: 0L
            CustomerEditScreen(repository = repository, customerId = customerId, onBack = { navController.popBackStack() })
        }

        composable(Routes.ITEMS) {
            ItemsListScreen(
                repository = repository,
                onBack = { navController.popBackStack() },
                onAddItem = { navController.navigate(Routes.itemEdit(0)) },
                onOpenItem = { id -> navController.navigate(Routes.itemEdit(id)) }
            )
        }
        composable(
            Routes.ITEM_EDIT,
            arguments = listOf(navArgument("itemId") { type = NavType.LongType })
        ) { backStackEntry ->
            val itemId = backStackEntry.arguments?.getLong("itemId") ?: 0L
            ItemEditScreen(repository = repository, itemId = itemId, onBack = { navController.popBackStack() })
        }

        composable(Routes.QUOTATIONS) {
            QuotationsListScreen(
                repository = repository,
                onBack = { navController.popBackStack() },
                onNewQuotation = { navController.navigate(Routes.quotationEdit(0)) },
                onOpenQuotation = { id -> navController.navigate(Routes.quotationDetail(id)) }
            )
        }
        composable(
            Routes.QUOTATION_EDIT,
            arguments = listOf(navArgument("quotationId") { type = NavType.LongType })
        ) { backStackEntry ->
            val quotationId = backStackEntry.arguments?.getLong("quotationId") ?: 0L
            QuotationEditScreen(
                repository = repository,
                quotationId = quotationId,
                onBack = { navController.popBackStack() },
                onSaved = { id ->
                    navController.popBackStack()
                    navController.navigate(Routes.quotationDetail(id))
                }
            )
        }
        composable(
            Routes.QUOTATION_DETAIL,
            arguments = listOf(navArgument("quotationId") { type = NavType.LongType })
        ) { backStackEntry ->
            val quotationId = backStackEntry.arguments?.getLong("quotationId") ?: 0L
            QuotationDetailScreen(
                repository = repository,
                quotationId = quotationId,
                onBack = { navController.popBackStack() },
                onEdit = { id -> navController.navigate(Routes.quotationEdit(id)) },
                onOpenInvoice = { id ->
                    navController.navigate(Routes.invoiceDetail(id)) {
                        popUpTo(Routes.QUOTATIONS)
                    }
                }
            )
        }

        composable(Routes.INVOICES) {
            InvoicesListScreen(
                repository = repository,
                onBack = { navController.popBackStack() },
                onNewInvoice = { navController.navigate(Routes.invoiceEdit(0)) },
                onOpenInvoice = { id -> navController.navigate(Routes.invoiceDetail(id)) }
            )
        }
        composable(
            Routes.INVOICE_EDIT,
            arguments = listOf(navArgument("invoiceId") { type = NavType.LongType })
        ) { backStackEntry ->
            val invoiceId = backStackEntry.arguments?.getLong("invoiceId") ?: 0L
            InvoiceEditScreen(
                repository = repository,
                invoiceId = invoiceId,
                onBack = { navController.popBackStack() },
                onSaved = { id ->
                    navController.popBackStack()
                    navController.navigate(Routes.invoiceDetail(id))
                }
            )
        }
        composable(
            Routes.INVOICE_DETAIL,
            arguments = listOf(navArgument("invoiceId") { type = NavType.LongType })
        ) { backStackEntry ->
            val invoiceId = backStackEntry.arguments?.getLong("invoiceId") ?: 0L
            InvoiceDetailScreen(
                repository = repository,
                invoiceId = invoiceId,
                onBack = { navController.popBackStack() },
                onEdit = { id -> navController.navigate(Routes.invoiceEdit(id)) }
            )
        }

        composable(Routes.SETTINGS) {
            SettingsScreen(repository = repository, onBack = { navController.popBackStack() })
        }
    }
}
