# MediaPipe JNI and protobuf-lite resolve these classes and fields by name.
-keep class com.google.mediapipe.framework.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { <fields>; }
# Flogger finds the class that owns a logger by looking for its own class names on the stack, and
# loads its platform classes by name.
-keep class com.google.common.flogger.** { *; }
# Profiling and graph-template messages that MediaPipe's framework mentions but its AAR does not ship.
-dontwarn com.google.mediapipe.proto.CalculatorProfileProto$CalculatorProfile
-dontwarn com.google.mediapipe.proto.GraphTemplateProto$CalculatorGraphTemplate
# Room constructs WorkManager's generated database by reflection at process startup.
-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }
