# Entrega: firmar y publicar el APK

## Firma

Un APK de entrega debe estar firmado con una llave que **solo tú tienes**. Si la pierdes, nadie podrá actualizar la app instalada (habría que desinstalar e instalar de nuevo).

La llave del proyecto se creó con:

```powershell
keytool -genkeypair -keystore apps\android\keystore\ruta-tecnica.jks -alias ruta-tecnica -keyalg RSA -keysize 2048 -validity 10000
```

Los datos de la llave van en `apps/android/keystore.properties` (ni el archivo `.jks` ni este están en git). **Guarda una copia de ambos en un lugar seguro** (administrador de contraseñas o USB).

## Compilar en tu equipo

```powershell
cd apps\android
.\gradlew apkDeEntrega -PnombreVersion=1.0.0 -PcodigoVersion=10000
# deja apk\ruta-tecnica-1.0.0.apk, firmado
```

Verificar la firma: `apksigner verify --print-certs -v apk\ruta-tecnica-1.0.0.apk`.

## Publicar en GitHub (automático)

1. En el repositorio: **Settings → Secrets and variables → Actions**, crea:

| Secreto              | Valor                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `RT_KEYSTORE_BASE64` | El `.jks` en base64: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("ruta-tecnica.jks"))` |
| `RT_KEYSTORE_CLAVE`  | `storePassword` de `keystore.properties`                                                      |
| `RT_ALIAS`           | `ruta-tecnica`                                                                                |
| `RT_ALIAS_CLAVE`     | `keyPassword` de `keystore.properties`                                                        |
| `SUPABASE_URL`       | La URL del proyecto de Supabase                                                               |
| `SUPABASE_CLAVE`     | La llave **publicable** (`sb_publishable_…`)                                                  |

2. Agrega la versión a `CHANGELOG.md` (un título `## 1.0.0` con sus notas).
3. Crea y sube la etiqueta:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

El flujo «Publicar versión» corre las pruebas de Android, compila y firma el APK, verifica la firma y crea la versión de GitHub con el APK y las notas.

El número interno de versión (`versionCode`) sale de la etiqueta: `1.2.3` → `10203`. Debe subir en cada versión.
