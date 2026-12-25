package cc.evuo.granea.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import android.widget.RemoteViewsService

class PhotoWidgetService : RemoteViewsService() {
  override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
    PhotoFactory(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))
}

/** Hands the launcher one photo at a time. */
private class PhotoFactory(private val context: Context, private val widget: Int) : RemoteViewsService.RemoteViewsFactory {
  private var photos: List<WidgetPhoto> = emptyList()
  private var texts = context
  private var frame = PhotoFrame.of(context, widget, 0)

  override fun onCreate() = Unit

  override fun onDataSetChanged() {
    val state = WidgetStore.read(context)
    photos = state?.photos.orEmpty()
    texts = PhotoWidget.localized(context, state)
    frame = PhotoFrame.of(context, widget, photos.size)
  }

  override fun onDestroy() {
    photos = emptyList()
  }

  override fun getCount() = photos.size

  override fun getViewAt(position: Int): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.granea_widget_photo)
    val photo = photos.getOrNull(position) ?: return views
    views.setImageViewBitmap(R.id.granea_widget_photo, frame.decode(photo.file))
    views.setContentDescription(R.id.granea_widget_photo,
      texts.getString(R.string.granea_widget_photo, position + 1, photos.size))
    val link = Uri.Builder().scheme("granea").authority("widget").appendPath("photo").appendPath(photo.id).build()
    // A flipper drops the taps on the root of its items, so the link belongs to the picture.
    views.setOnClickFillInIntent(R.id.granea_widget_photo, Intent().setData(link))
    return views
  }

  override fun getLoadingView() = RemoteViews(context.packageName, R.layout.granea_widget_photo)
  override fun getViewTypeCount() = 1
  override fun getItemId(position: Int) = photos.getOrNull(position)?.file?.name?.hashCode()?.toLong() ?: position.toLong()
  override fun hasStableIds() = true
}
