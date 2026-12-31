# FeaturePulse SDK consumer rules
-keep class com.featurepulse.** { *; }
-keepclassmembers class com.featurepulse.** { *; }
-dontwarn com.featurepulse.**

# Fragment class names are part of a feature's id. Renamed differently in every release, each
# release would look like a new set of features.
-keepnames class * extends androidx.fragment.app.Fragment

# OkHttp (transitive dependency)
-dontwarn okhttp3.**
-dontwarn okio.**
-keep class okhttp3.** { *; }
-keep interface okhttp3.** { *; }

# WorkManager (transitive dependency)
-keep class androidx.work.** { *; }
-keepclassmembers class androidx.work.** { *; }
