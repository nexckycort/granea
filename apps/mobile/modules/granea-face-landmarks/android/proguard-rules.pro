# MediaPipe 1.0.0 ships no consumer rules. Its native library finds these classes and their members
# by name, and protobuf-lite reads message fields reflectively.
-keep class com.google.mediapipe.framework.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { <fields>; }
# Profiling and graph-template messages that MediaPipe's framework mentions but its AAR does not ship.
-dontwarn com.google.mediapipe.proto.CalculatorProfileProto$CalculatorProfile
-dontwarn com.google.mediapipe.proto.GraphTemplateProto$CalculatorGraphTemplate
