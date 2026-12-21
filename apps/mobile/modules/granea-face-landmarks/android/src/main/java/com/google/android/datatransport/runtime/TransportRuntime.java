package com.google.android.datatransport.runtime;

import android.content.Context;
import com.google.android.datatransport.Encoding;
import com.google.android.datatransport.Transformer;
import com.google.android.datatransport.Transport;
import com.google.android.datatransport.TransportFactory;

/**
 * Stands in for Google's datatransport library, which MediaPipe Tasks uses to upload usage statistics
 * (app id, app version, task name, latencies). MediaPipe links against these entry points, so they have
 * to exist, but Granea ships no uploader: every event is discarded here and nothing is stored or sent.
 * The real library is excluded in build.gradle. A dependency that brings it back fails the build with
 * duplicate classes instead of silently re-enabling uploads.
 */
public final class TransportRuntime {
  private static final TransportRuntime INSTANCE = new TransportRuntime();

  private TransportRuntime() {}

  public static void initialize(Context context) {}

  public static TransportRuntime getInstance() {
    return INSTANCE;
  }

  public TransportFactory newFactory(Destination destination) {
    return new TransportFactory() {
      @Override
      public <T> Transport<T> getTransport(String name, Class<T> payloadType, Encoding payloadEncoding, Transformer<T, byte[]> transformer) {
        return event -> {};
      }
    };
  }
}
