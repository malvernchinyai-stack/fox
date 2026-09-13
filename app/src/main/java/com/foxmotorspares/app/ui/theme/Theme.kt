package com.foxmotorspares.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val FoxLightColorScheme = lightColorScheme(
    primary = FoxOrange,
    onPrimary = FoxWhite,
    primaryContainer = FoxOrangeLight,
    onPrimaryContainer = FoxBlack,
    secondary = FoxSilver,
    onSecondary = FoxWhite,
    secondaryContainer = FoxSilverLight,
    onSecondaryContainer = FoxBlack,
    background = FoxOffWhite,
    onBackground = FoxBlack,
    surface = FoxWhite,
    onSurface = FoxBlack,
    surfaceVariant = FoxSilverLight,
    onSurfaceVariant = FoxCharcoal,
    error = FoxError,
    onError = FoxWhite
)

private val FoxDarkColorScheme = darkColorScheme(
    primary = FoxOrange,
    onPrimary = FoxWhite,
    primaryContainer = FoxOrangeDark,
    onPrimaryContainer = FoxWhite,
    secondary = FoxSilverLight,
    onSecondary = FoxBlack,
    secondaryContainer = FoxCharcoal,
    onSecondaryContainer = FoxSilverLight,
    background = FoxBlack,
    onBackground = FoxOffWhite,
    surface = FoxCharcoal,
    onSurface = FoxOffWhite,
    surfaceVariant = FoxCharcoal,
    onSurfaceVariant = FoxSilverLight,
    error = FoxError,
    onError = FoxWhite
)

@Composable
fun FoxMotorSparesTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) FoxDarkColorScheme else FoxLightColorScheme
    MaterialTheme(
        colorScheme = colorScheme,
        typography = FoxTypography,
        content = content
    )
}
