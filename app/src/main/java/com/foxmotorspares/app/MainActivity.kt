package com.foxmotorspares.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.compose.rememberNavController
import com.foxmotorspares.app.ui.navigation.FoxNavGraph
import com.foxmotorspares.app.ui.theme.FoxMotorSparesTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val repository = (application as FoxMotorSparesApp).repository

        setContent {
            FoxApp(repository)
        }
    }
}

@Composable
private fun FoxApp(repository: com.foxmotorspares.app.repository.FoxRepository) {
    FoxMotorSparesTheme {
        Surface(modifier = Modifier.fillMaxSize()) {
            val navController = rememberNavController()
            FoxNavGraph(navController = navController, repository = repository)
        }
    }
}
