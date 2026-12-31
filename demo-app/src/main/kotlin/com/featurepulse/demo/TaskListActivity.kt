package com.featurepulse.demo

import android.content.Intent
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SearchView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.CheckBox
import android.widget.TextView
import com.featurepulse.demo.databinding.ActivityTaskListBinding

data class Task(val title: String, val subtitle: String)

class TaskAdapter(
    private val tasks: List<Task>,
    private val onClick: (Task) -> Unit
) : RecyclerView.Adapter<TaskAdapter.VH>() {

    inner class VH(view: View) : RecyclerView.ViewHolder(view) {
        val title: TextView    = view.findViewById(R.id.text_title)
        val subtitle: TextView = view.findViewById(R.id.text_subtitle)
        val check: CheckBox    = view.findViewById(R.id.check_done)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        VH(LayoutInflater.from(parent.context).inflate(R.layout.item_task, parent, false))

    override fun getItemCount() = tasks.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val task = tasks[position]
        holder.title.text    = task.title
        holder.subtitle.text = task.subtitle
        holder.check.isChecked = false
        holder.itemView.setOnClickListener { onClick(task) }
    }
}

class TaskListActivity : AppCompatActivity() {
    private lateinit var binding: ActivityTaskListBinding

    private val tasks = listOf(
        Task("Design new onboarding flow",        "Due today · High priority"),
        Task("Fix crash on checkout screen",       "Due tomorrow · High priority"),
        Task("Write unit tests for auth module",   "Due in 2 days · Medium priority"),
        Task("Update README with API changes",     "Due in 3 days · Low priority"),
        Task("Review pull request #142",           "Due today · Medium priority"),
        Task("Set up CI pipeline",                 "Due in 5 days · Low priority"),
        Task("Migrate database to PostgreSQL",     "Due next week · High priority"),
        Task("Conduct user interviews",            "Due next week · Medium priority"),
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityTaskListBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)
        title = getString(R.string.title_task_list)

        binding.recyclerTasks.layoutManager = LinearLayoutManager(this)
        binding.recyclerTasks.adapter = TaskAdapter(tasks) { task ->
            startActivity(Intent(this, TaskDetailActivity::class.java)
                .putExtra("task_title", task.title)
                .putExtra("task_subtitle", task.subtitle))
        }

        binding.btnCreateTask.setOnClickListener {
            Toast.makeText(this, "Create task — coming soon!", Toast.LENGTH_SHORT).show()
        }

        binding.btnFilter.setOnCheckedChangeListener { _, _ ->
            Toast.makeText(this, "Filter applied", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.menu_task_list, menu)
        val searchItem = menu.findItem(R.id.btn_search)
        val searchView = searchItem.actionView as SearchView
        searchView.queryHint = "Search tasks…"
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        return when (item.itemId) {
            R.id.btn_sort      -> { Toast.makeText(this, "Sort: Name / Date / Priority", Toast.LENGTH_SHORT).show(); true }
            R.id.menu_projects -> { startActivity(Intent(this, ProjectActivity::class.java)); true }
            R.id.menu_settings -> { startActivity(Intent(this, SettingsActivity::class.java)); true }
            R.id.menu_stats    -> { startActivity(Intent(this, StatsActivity::class.java)); true }
            else               -> super.onOptionsItemSelected(item)
        }
    }
}
