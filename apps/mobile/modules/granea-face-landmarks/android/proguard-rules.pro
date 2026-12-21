# MediaPipe 1.0.0 ships no consumer rules. Its native library finds these classes and their members
# by name, and protobuf-lite reads message fields reflectively.
-keep class com.google.mediapipe.framework.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { <fields>; }
# Compile-time annotations that MediaPipe and its logger reference but do not ship.
-dontwarn com.google.auto.value.**
-dontwarn javax.lang.model.**
