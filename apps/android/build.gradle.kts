plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
}

// El proyecto vive en OneDrive: la carpeta de compilación va a la carpeta temporal para que no se
// sincronice. Tiene nombre propio porque la computadora tiene un script global de Gradle que manda
// todo a una sola carpeta y el módulo "app" chocaría con el de otros proyectos.
allprojects {
    layout.buildDirectory.set(File(System.getProperty("java.io.tmpdir"), "rutatecnica-build/${project.name}"))
}
