package cc.evuo.granea.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import java.util.Locale

/**
 * Shows the latest photos one after another. The launcher turns them with an `AdapterViewFlipper`, which only
 * runs while the home screen is visible, so nothing wakes the phone or Granea.
 */
class PhotoWidget : AppWidgetProvider() {
  /** The system calls this when a widget is placed, after a restart, and after Granea is updated. */
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    show(context, manager, ids)
    WidgetStore.observer?.invoke()
  }

  /** The photos are cropped to the size of the widget, so a new size needs new ones. */
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
    show(context, manager, intArrayOf(id))

  /** The last widget is gone. Nothing of the library stays outside it. */
  override fun onDisabled(context: Context) = WidgetStore.clear(context)

  companion object {
    internal fun component(context: Context) = ComponentName(context, PhotoWidget::class.java)

    private fun ids(context: Context): IntArray =
      AppWidgetManager.getInstance(context)?.getAppWidgetIds(component(context)) ?: IntArray(0)

    internal fun installed(context: Context) = ids(context).isNotEmpty()

    internal fun refresh(context: Context) {
      val ids = ids(context)
      if (ids.isNotEmpty()) show(context, AppWidgetManager.getInstance(context), ids)
    }

    /** The language chosen inside Granea, or the one of the phone before Granea has written anything. */
    internal fun localized(context: Context, state: WidgetState?): Context {
      val language = state?.language ?: return context
      val configuration = android.content.res.Configuration(context.resources.configuration)
      configuration.setLocale(Locale.forLanguageTag(language))
      return context.createConfigurationContext(configuration)
    }

    private fun show(context: Context, manager: AppWidgetManager, ids: IntArray) {
      val state = WidgetStore.read(context)
      for (id in ids) manager.updateAppWidget(id, views(context, state, id))
      if (state?.photos?.isNotEmpty() == true) manager.notifyAppWidgetViewDataChanged(ids, R.id.granea_widget_photos)
    }

    private fun views(context: Context, state: WidgetState?, id: Int): RemoteViews {
      val count = state?.photos?.size ?: 0
      // RemoteViews cannot change how a flipper turns, so a single photo has a layout that never turns.
      val views = RemoteViews(context.packageName, if (count == 1) R.layout.granea_widget_still else R.layout.granea_widget)
      views.setViewVisibility(R.id.granea_widget_photos, if (count > 0) View.VISIBLE else View.GONE)
      views.setViewVisibility(R.id.granea_widget_empty, if (count > 0) View.GONE else View.VISIBLE)
      if (count == 0) {
        val text = if (state == null) R.string.granea_widget_open else R.string.granea_widget_shoot
        views.setTextViewText(R.id.granea_widget_message, localized(context, state).getString(text))
        val link = if (state == null) "granea://widget" else "granea://camera"
        views.setOnClickPendingIntent(R.id.granea_widget_empty, PendingIntent.getActivity(context, if (state == null) 1 else 2,
          open(context).setData(Uri.parse(link)), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        return views
      }
      // The launcher keeps one connection per intent, so each widget needs an intent of its own.
      val service = Intent(context, PhotoWidgetService::class.java)
        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
        .setData(Uri.parse("granea-widget://photos/$id"))
      @Suppress("DEPRECATION")
      views.setRemoteAdapter(R.id.granea_widget_photos, service)
      // Each photo fills in its own link, which an immutable intent would ignore. The activity is fixed here.
      val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
      views.setPendingIntentTemplate(R.id.granea_widget_photos,
        PendingIntent.getActivity(context, 0, open(context), PendingIntent.FLAG_UPDATE_CURRENT or mutable))
      return views
    }

    private fun open(context: Context): Intent = Intent(Intent.ACTION_VIEW)
      .setComponent(context.packageManager.getLaunchIntentForPackage(context.packageName)?.component)
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
  }
}
