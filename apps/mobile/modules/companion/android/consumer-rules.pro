# These pinned AARs contain no consumer rules. Preserve JNA's reflective/native API.
# https://github.com/alphacep/vosk-android-demo/blob/master/app/proguard-rules.pro
-keep class com.sun.jna.* { *; }
-keepclassmembers class * extends com.sun.jna.* { public *; }
# Desktop-only window access is unused on Android, which has no AWT.
-dontwarn java.awt.**
