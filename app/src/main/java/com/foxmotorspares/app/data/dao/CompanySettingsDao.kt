package com.foxmotorspares.app.data.dao

import androidx.room.Dao
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Upsert
import com.foxmotorspares.app.data.entity.CompanySettings
import kotlinx.coroutines.flow.Flow

@Dao
interface CompanySettingsDao {
    @Query("SELECT * FROM company_settings WHERE id = 1 LIMIT 1")
    fun observe(): Flow<CompanySettings?>

    @Query("SELECT * FROM company_settings WHERE id = 1 LIMIT 1")
    suspend fun get(): CompanySettings?

    @Upsert
    suspend fun upsert(settings: CompanySettings)
}
