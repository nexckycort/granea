#include <jni.h>
#include <libraw/libraw.h>
#include <cstring>
#include <new>

// The Java consumer reads the mosaic synchronously. LibRaw owns the buffer until it returns.
extern "C" JNIEXPORT jint JNICALL
Java_cc_evuo_granea_raw_CanonDecoder_unpack(JNIEnv *env, jobject, jbyteArray path,
    jlong available, jdoubleArray metadata, jobject consumer) {
  try {
    if (env->GetArrayLength(metadata) != 25) return 1;
    LibRaw raw;
    auto &d = raw.imgdata;
    auto &s = d.sizes;
    auto &c = d.color;
    d.rawparams.max_raw_memory_mb = 192;
    const auto length = env->GetArrayLength(path);
    if (length < 1 || length >= 4096) return 1;
    char file[4096] = {};
    env->GetByteArrayRegion(path, 0, length, reinterpret_cast<jbyte *>(file));
    if (raw.open_file(file) || strcmp(d.idata.make, "Canon") || d.idata.filters < 1000 ||
        d.idata.colors != 3 || d.idata.dng_version) return 1;
    const auto count = jlong(s.raw_width) * s.raw_height;
    if (count > 64000000) return 2;
    if (count * 3 > available) return 3;
    if (s.width < 8 || s.height < 8 || s.left_margin + s.width > s.raw_width ||
        s.top_margin + s.height > s.raw_height) return 4;
    const int status = raw.unpack();
    if (status == LIBRAW_UNSUFFICIENT_MEMORY) return 3;
    if (status || raw.error_count() || !d.rawdata.raw_image || s.raw_pitch != 2u*s.raw_width) return 4;
    double values[25] = {double(s.width),double(s.height),double(s.flip),double(s.raw_width),double(c.maximum)};
    for(int i=0;i<4;++i) {
      int channel = raw.COLOR(i/2,i%2);
      if(channel<0 || channel>3) return 1;
      values[5+i] = channel==3 ? 1 : channel;
      values[9+i] = double(c.black) + c.cblack[channel];
      if(values[9+i]>=c.maximum) return 4;
    }
    for(int i=0;i<3;++i) {
      values[13+i] = c.cam_mul[i]>0 ? c.cam_mul[i] : c.pre_mul[i];
      for(int j=0;j<3;++j) values[16+i*3+j] = c.cam_xyz[i][j];
    }
    env->SetDoubleArrayRegion(metadata,0,25,values);
    const auto start = jlong(s.top_margin)*s.raw_width+s.left_margin;
    const auto samples = jlong(s.height-1)*s.raw_width+s.width;
    if(start+samples>count) return 4;
    auto buffer=env->NewDirectByteBuffer(d.rawdata.raw_image+start,samples*2);
    if (!buffer) return 3;
    auto accept=env->GetMethodID(env->GetObjectClass(consumer),"accept","(Ljava/lang/Object;)V");
    if (!accept) return 1;
    env->CallVoidMethod(consumer,accept,buffer);
    return 0;
  } catch(const std::bad_alloc &) { return 3; }
    catch(...) { return 4; }
}
