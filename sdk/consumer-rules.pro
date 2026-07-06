# FeaturePulse SDK consumer rules
-keep class com.featurepulse.** { *; }
-keepclassmembers class com.featurepulse.** { *; }
-dontwarn com.featurepulse.**

# OkHttp (transitive dependency)
-dontwarn okhttp3.**
-dontwarn okio.**
-keep class okhttp3.** { *; }
-keep interface okhttp3.** { *; }

# WorkManager (transitive dependency)
-keep class androidx.work.** { *; }
-keepclassmembers class androidx.work.** { *; }
