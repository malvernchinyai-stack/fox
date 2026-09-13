package com.foxmotorspares.app.data.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

enum class ItemCategory {
    ENGINE,
    GEARBOX,
    SPARE_PART,
    ACCESSORY,
    OTHER
}

@Entity(tableName = "items")
data class Item(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val category: ItemCategory = ItemCategory.SPARE_PART,
    val partNumber: String = "",
    val unit: String = "each",
    val unitPrice: Double = 0.0,
    val quantityInStock: Int = 0,
    val lowStockThreshold: Int = 2,
    val notes: String = "",
    val createdAt: Long = System.currentTimeMillis()
)
