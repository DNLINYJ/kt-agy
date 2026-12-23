"""``kt_agy/creature/compaction.py``: agy's own compaction is noticed."""

from kohakuterrarium.core.memory.model import USER
from kohakuterrarium.core.memory.store import notes_of

from kt_agy.creature.compaction import CompactionWatch

from agy_helpers import build_agy, sent


def falls(*used, session="s-1", watch=None):
    watch = watch or CompactionWatch()
    return [watch.fell_from(session, number) for number in used]


def test_a_sharp_fall_is_reported_once_with_the_size_before():
    assert falls(20_000, 90_000, 30_000, 31_000) == [None, None, 90_000, None]
    assert falls(90_000, 30_000, 70_000, 20_000) == [None, 90_000, None, 70_000]


def test_growth_a_small_fall_and_a_missing_number_are_none():
    assert falls(0, 20_000, 0, None, 90_000, 46_000, 0) == [None] * 7


def test_another_session_starts_anew():
    watch = CompactionWatch()
    falls(90_000, watch=watch)
    assert falls(10_000, 12_000, session="s-2", watch=watch) == [None, None]


async def test_the_notes_go_to_agy_again_after_its_compaction(agy, tmp_path):
    creature, out = build_agy(tmp_path)
    async with creature:
        await creature.run("context 20000 90000")
        notes_of(creature).write("plan", "SHIP ON FRIDAY", USER)
        await creature.run("context 95000")
        assert out.of("harness_compact_done") == []
        await creature.run("context 96000 30000 33000")
        [done] = out.of("harness_compact_done")
        assert (done["before"], done["after"]) == (96_000, 30_000)
        assert done["detail"] == "agy compacted its context: 96,000 to 30,000 tokens"
        await creature.run("context 34000")
        await creature.run("context 35000")
    texts = [p["prompt"][0]["text"] for p in sent(agy, "session/prompt")]
    assert ["SHIP ON FRIDAY" in text for text in texts] == [
        False,
        True,
        False,
        True,
        False,
    ]
    assert texts[3].endswith("context 34000")
