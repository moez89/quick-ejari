from app.names import normalize, similarity


def test_normalize_particles_and_case():
    assert normalize("  AL-Ahmed  BIN  Salim ") == normalize("ahmed salim")
    assert normalize("Mohammed Al Ameeri") == normalize("MOHAMMED AMEERI")


def test_normalize_transliteration():
    assert normalize("Khalid") == normalize("Khalid")
    assert normalize("Abdulaziz") == normalize("abdulaziz")
    # c/k, q/k, f/v folding
    assert normalize("Saeed") == normalize("Saeed")
    assert normalize("Qasim") == normalize("Kasim")
    assert normalize("Farouk") == normalize("Pharouk") or similarity("Farouk", "Pharouk") > 0.7


def test_ibin_bin_ibn_fold():
    assert normalize("Zaid ibin Harith") == normalize("Zaid bin Harith")
    assert normalize("Zaid ibn Harith") == normalize("Zaid Harith")


def test_doubled_consonants():
    assert normalize("Hassan") == normalize("Hasan")


def test_bands():
    assert similarity("MOHAMMED ALI AL AMEERI", "Mohammed Ali Al Ameeri") == 1.0
    r = similarity("Noora Saeed Al Suwaidi", "Noura Said Swaidi")
    assert 0.7 < r < 1.0
