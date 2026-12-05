// GENERATED from nav.schema. Do not edit.
// Schema version 3

package app.nav

import kotlinx.serialization.Serializable

@Serializable
sealed interface Sheet {
    @Serializable data class Item(val id: ItemId) : Sheet
    @Serializable data class Review(val id: ItemId, val rating: Int?) : Sheet
    @Serializable data class Filters(val sort: FiltersSort?) : Sheet

    @Serializable
    sealed interface Books : Sheet {
        @Serializable data class Chapter(val id: ItemId, val chapter: Int) : Books
    }

    @Serializable
    sealed interface Podcasts : Sheet {
        @Serializable data class Show(val showId: ShowId) : Podcasts
        @Serializable data class Episode(val showId: ShowId, val n: Int) : Podcasts
    }
}

@JvmInline
@Serializable
value class ItemId private constructor(val raw: String) {
    companion object {
        private val pattern = Regex("""^[a-z0-9-]{1,64}$""")
        fun parse(raw: String): ItemId? = if (pattern.matches(raw)) ItemId(raw) else null
    }
}

@JvmInline
@Serializable
value class ShowId private constructor(val raw: String) {
    companion object {
        private val pattern = Regex("""^[a-z0-9-]{1,64}$""")
        fun parse(raw: String): ShowId? = if (pattern.matches(raw)) ShowId(raw) else null
    }
}

@Serializable
enum class FiltersSort(val raw: String) { POPULAR("popular"), RECENT("recent"), TITLE("title") }

/** Guards the app must implement. Adding a guard to the schema breaks the build until it is implemented. */
interface NavGuards {
    suspend fun auth(): GuardResult
    suspend fun itemAvailable(id: ItemId): GuardResult
    suspend fun regionPodcasts(): GuardResult
}

sealed interface GuardResult {
    data object Allow : GuardResult
    data object Drop : GuardResult
    data object Login : GuardResult
    data class Redirect(val sheets: List<Sheet>) : GuardResult
}
