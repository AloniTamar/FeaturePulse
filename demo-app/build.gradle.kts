// demo-app/build.gradle.kts
plugins {
    id("com.android.application")
    kotlin("android")
}

android {
    namespace = "com.featurepulse.demo"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.featurepulse.demo"
        minSdk = 21
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "FP_API_KEY", "\"${project.findProperty("FP_API_KEY") ?: ""}\"")
        // A local server, seen from the emulator: ./gradlew :demo-app:installDebug -PFP_SERVER_URL=http://10.0.2.2:3000
        buildConfigField("String", "FP_SERVER_URL", "\"${project.findProperty("FP_SERVER_URL") ?: "https://featurepulse-production-d81d.up.railway.app"}\"")
        buildConfigField("String", "FP_APP_ID",  "\"${project.findProperty("FP_APP_ID")  ?: ""}\"")
    }
    // Minified like a real app, to check that features keep their ids: ./gradlew :demo-app:installRelease
    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    buildFeatures { viewBinding = true; buildConfig = true; compose = true }
    composeOptions { kotlinCompilerExtensionVersion = "1.5.10" }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(project(":sdk"))
    implementation(project(":sdk-compose"))
    implementation(platform("androidx.compose:compose-bom:2024.02.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.8.2")
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("com.google.android.material:material:1.11.0")
    implementation("androidx.fragment:fragment-ktx:1.6.2")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")
}
