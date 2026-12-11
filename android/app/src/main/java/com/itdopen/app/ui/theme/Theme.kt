package com.itdopen.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val CobaltAccent = Color(0xFF2589FF)

private val LightPalette = lightColorScheme(
    primary = CobaltAccent,
    onPrimary = Color.White,
    background = Color(0xFFF5F5F7),
    onBackground = Color(0xFF141414),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF141414),
    surfaceVariant = Color(0xFFF2F3F7),
    onSurfaceVariant = Color(0xFF5A5D66),
    outline = Color(0xFFE6E8EE),
    error = Color(0xFFDC2626),
)

private val DarkPalette = darkColorScheme(
    primary = CobaltAccent,
    onPrimary = Color.White,
    background = Color(0xFF0E0E10),
    onBackground = Color(0xFFF4F4F6),
    surface = Color(0xFF18181B),
    onSurface = Color(0xFFF4F4F6),
    surfaceVariant = Color(0xFF232328),
    onSurfaceVariant = Color(0xFF9EA2AE),
    outline = Color(0xFF2B2B31),
    error = Color(0xFFF87171),
)

@Composable
fun ItdOpenTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkPalette else LightPalette,
        content = content,
    )
}
