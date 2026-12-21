package cc.evuo.granea.face;

import android.os.ParcelFileDescriptor;

interface IFaceScan {
  List detect(in ParcelFileDescriptor preview);
}
