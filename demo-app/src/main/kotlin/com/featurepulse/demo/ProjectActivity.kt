package com.featurepulse.demo

import android.os.Bundle
import android.view.LayoutInflater
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.featurepulse.demo.databinding.ActivityProjectBinding

data class Project(val name: String, val taskCount: String)

class ProjectAdapter(private val projects: List<Project>) : RecyclerView.Adapter<ProjectAdapter.VH>() {
    inner class VH(view: View) : RecyclerView.ViewHolder(view) {
        val name: TextView  = view.findViewById(R.id.text_project_name)
        val tasks: TextView = view.findViewById(R.id.text_project_tasks)
    }
    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        VH(LayoutInflater.from(parent.context).inflate(R.layout.item_project, parent, false))
    override fun getItemCount() = projects.size
    override fun onBindViewHolder(holder: VH, position: Int) {
        holder.name.text  = projects[position].name
        holder.tasks.text = projects[position].taskCount
    }
}

class ProjectActivity : AppCompatActivity() {
    private lateinit var binding: ActivityProjectBinding

    private val projects = listOf(
        Project("Mobile App v2.0",  "8 tasks · 3 active"),
        Project("Backend Refactor", "12 tasks · 5 active"),
        Project("Design System",    "5 tasks · 2 active"),
        Project("Q3 Marketing",     "7 tasks · 1 active"),
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityProjectBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)

        binding.recyclerProjects.layoutManager = LinearLayoutManager(this)
        binding.recyclerProjects.adapter = ProjectAdapter(projects)

        binding.btnNewProject.setOnClickListener {
            Toast.makeText(this, "New project — coming soon!", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.menu_project, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        return when (item.itemId) {
            R.id.btn_share_project -> { Toast.makeText(this, "Share project link", Toast.LENGTH_SHORT).show(); true }
            R.id.btn_export_tasks  -> { Toast.makeText(this, "Exporting tasks…",   Toast.LENGTH_SHORT).show(); true }
            android.R.id.home      -> { finish(); true }
            else                   -> super.onOptionsItemSelected(item)
        }
    }
}
