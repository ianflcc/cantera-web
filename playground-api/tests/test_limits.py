from app.limits import DailyLimit


def test_limit_allows_30_then_blocks_31st():
    lim = DailyLimit(30, now=lambda: 5000.0)
    assert all(lim.hit("1.2.3.4") for _ in range(30))
    assert lim.hit("1.2.3.4") is False
    assert lim.hit("5.6.7.8") is True


def test_limit_resets_next_day():
    t = [5000.0]
    lim = DailyLimit(2, now=lambda: t[0])
    assert lim.hit("ip") and lim.hit("ip") and not lim.hit("ip")
    t[0] += 86400
    assert lim.hit("ip")
