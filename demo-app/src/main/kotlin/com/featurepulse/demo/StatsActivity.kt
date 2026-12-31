package com.featurepulse.demo

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.featurepulse.compose.featurePulseScreen

/** A Compose screen, with one control left without a tag to show how that looks in the portal. */
class StatsActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { StatsScreen { toast(it) } } }
    }

    private fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_SHORT).show()
}

@Composable
private fun StatsScreen(onAction: (String) -> Unit) {
    var weekly by remember { mutableStateOf(true) }
    LazyColumn(Modifier.featurePulseScreen("Stats")) {
        item {
            Column(Modifier.padding(16.dp)) {
                Text("Your week", style = MaterialTheme.typography.headlineSmall)
                Button({ onAction("Report shared") }, Modifier.testTag("btn_share_report")) { Text("Share report") }
                OutlinedButton({ onAction("Exported") }, Modifier.testTag("btn_export_csv")) { Text("Export CSV") }
                Row { Text("Weekly summary"); Switch(weekly, { weekly = it }) }
            }
        }
        items(20) { day ->
            Text(
                "Day ${day + 1}",
                Modifier.fillMaxWidth().testTag("day_$day").clickable { onAction("Day ${day + 1}") }.padding(16.dp)
            )
        }
        item {
            Button({ onAction("Statistics reset") }, Modifier.padding(16.dp).testTag("btn_reset_stats")) { Text("Reset statistics") }
        }
    }
}
