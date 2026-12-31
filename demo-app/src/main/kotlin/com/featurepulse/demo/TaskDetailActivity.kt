package com.featurepulse.demo

import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.featurepulse.demo.databinding.ActivityTaskDetailBinding
import com.featurepulse.demo.databinding.SheetReminderBinding
import com.google.android.material.bottomsheet.BottomSheetDialog

class TaskDetailActivity : AppCompatActivity() {
    private lateinit var binding: ActivityTaskDetailBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityTaskDetailBinding.inflate(layoutInflater)
        setContentView(binding.root)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)

        binding.textTaskTitle.text    = intent.getStringExtra("task_title")    ?: "Task"
        binding.textTaskSubtitle.text = intent.getStringExtra("task_subtitle") ?: ""

        binding.btnComplete.setOnClickListener {
            binding.btnComplete.text = "Completed!"
            binding.btnComplete.isEnabled = false
            Toast.makeText(this, "Task marked complete", Toast.LENGTH_SHORT).show()
        }

        binding.btnSetPriority.addOnButtonCheckedListener { _, _, _ ->
            Toast.makeText(this, "Priority updated", Toast.LENGTH_SHORT).show()
        }

        binding.btnSetReminder.setOnClickListener {
            showReminderSheet()
        }

        binding.btnShareTask.setOnClickListener {
            Toast.makeText(this, "Share via…", Toast.LENGTH_SHORT).show()
        }

        binding.btnAttachFile.setOnClickListener {
            Toast.makeText(this, "Attach file…", Toast.LENGTH_SHORT).show()
        }
    }

    private fun showReminderSheet() {
        val sheet = BottomSheetDialog(this)
        val options = SheetReminderBinding.inflate(layoutInflater)
        listOf(options.btnRemindTomorrow, options.btnRemindNextWeek).forEach { button ->
            button.setOnClickListener {
                Toast.makeText(this, "Reminder set: ${button.text}", Toast.LENGTH_SHORT).show()
                sheet.dismiss()
            }
        }
        sheet.setContentView(options.root)
        sheet.show()
    }

    override fun onSupportNavigateUp(): Boolean { finish(); return true }
}
