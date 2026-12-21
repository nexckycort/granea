package com.google.android.datatransport;

public final class Encoding {
  private static final Encoding ANY = new Encoding();

  private Encoding() {}

  public static Encoding of(String name) {
    return ANY;
  }
}
