package com.foxmotorspares.app.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverters
import com.foxmotorspares.app.data.dao.CompanySettingsDao
import com.foxmotorspares.app.data.dao.CustomerDao
import com.foxmotorspares.app.data.dao.InvoiceDao
import com.foxmotorspares.app.data.dao.ItemDao
import com.foxmotorspares.app.data.dao.QuotationDao
import com.foxmotorspares.app.data.entity.CompanySettings
import com.foxmotorspares.app.data.entity.Customer
import com.foxmotorspares.app.data.entity.Invoice
import com.foxmotorspares.app.data.entity.InvoiceLineItem
import com.foxmotorspares.app.data.entity.Item
import com.foxmotorspares.app.data.entity.Quotation
import com.foxmotorspares.app.data.entity.QuotationLineItem
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

@Database(
    entities = [
        CompanySettings::class,
        Customer::class,
        Item::class,
        Quotation::class,
        QuotationLineItem::class,
        Invoice::class,
        InvoiceLineItem::class
    ],
    version = 1,
    exportSchema = false
)
@TypeConverters(Converters::class)
abstract class AppDatabase : RoomDatabase() {
    abstract fun companySettingsDao(): CompanySettingsDao
    abstract fun customerDao(): CustomerDao
    abstract fun itemDao(): ItemDao
    abstract fun quotationDao(): QuotationDao
    abstract fun invoiceDao(): InvoiceDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "fox_motor_spares.db"
                ).addCallback(object : Callback() {
                    override fun onCreate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        super.onCreate(db)
                        // Seed default company profile on first launch so the
                        // company details are pre-filled and ready to use offline.
                        CoroutineScope(Dispatchers.IO).launch {
                            INSTANCE?.companySettingsDao()?.upsert(CompanySettings())
                        }
                    }
                }).fallbackToDestructiveMigration()
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
