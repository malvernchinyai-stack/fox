package com.foxmotorspares.app

import android.app.Application
import com.foxmotorspares.app.data.AppDatabase
import com.foxmotorspares.app.repository.FoxRepository

class FoxMotorSparesApp : Application() {
    lateinit var repository: FoxRepository
        private set

    override fun onCreate() {
        super.onCreate()
        val database = AppDatabase.getInstance(this)
        repository = FoxRepository(database)
    }
}
