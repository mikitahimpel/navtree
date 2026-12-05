package app.nav

import androidx.compose.runtime.*

/** Same state shape as the web's NavState and the iOS NavModel. */
class NavState {
    var scope by mutableStateOf("books")
    var tab by mutableStateOf("home")
    val sheets = mutableStateListOf<Sheet>()      // generated sealed interface

    fun open(sheet: Sheet) { sheets += sheet }
    fun close() { sheets.removeLastOrNull() }

    /** App Link → same pipeline: migrate → match → parents → guards. */
    suspend fun handle(uri: String, resolver: LinkResolver, guards: NavGuards) {
        val resolved = resolver.resolve(uri, guards)   // ported core, fixture-tested
        scope = resolved.scope
        tab = resolved.screen
        sheets.clear(); sheets += resolved.sheets
    }
}

@Composable
fun SheetContent(sheet: Sheet) = when (sheet) {   // exhaustive `when` on the sealed hierarchy
    is Sheet.Item -> ItemScreen(sheet.id)
    is Sheet.Review -> ReviewScreen(sheet.id, sheet.rating)
    is Sheet.Filters -> FiltersScreen(sheet.sort)
    is Sheet.Books.Chapter -> ChapterScreen(sheet.id, sheet.chapter)
    is Sheet.Podcasts.Show -> ShowScreen(sheet.showId)
    is Sheet.Podcasts.Episode -> EpisodeScreen(sheet.showId, sheet.n)
}

/*
 * AndroidManifest.xml (generated from the schema's `links`):
 *
 * <intent-filter android:autoVerify="true">
 *   <action android:name="android.intent.action.VIEW"/>
 *   <category android:name="android.intent.category.DEFAULT"/>
 *   <category android:name="android.intent.category.BROWSABLE"/>
 *   <data android:scheme="https" android:host="example.com" android:pathPrefix="/l/"/>
 * </intent-filter>
 */
