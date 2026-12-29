import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

final preferencesProvider = Provider<Preferences>(
  (ref) => Preferences.memory(),
);

class Preferences {
  Preferences.memory([Map<String, Object?>? values])
    : _values = values ?? {},
      _store = null;

  Preferences._(this._values, this._store);

  final Map<String, Object?> _values;
  final SharedPreferencesAsync? _store;
  Future<void> _pending = Future.value();

  static Future<Preferences> load() async {
    final store = SharedPreferencesAsync();

    try {
      return Preferences._(await store.getAll(), store);
    } catch (error) {
      debugPrint('Could not read Git Bro preferences: ${error.runtimeType}');

      return Preferences._({}, store);
    }
  }

  int? integer(String key) => _values[key] is int ? _values[key] as int : null;

  List<String> strings(String key) {
    final value = _values[key];

    return value is List ? value.whereType<String>().toList() : [];
  }

  // Linux and Windows store multiple settings in a single file. Serialize
  // writes so a tab change cannot overwrite a concurrent zoom change.
  Future<void> save(String key, Object value) {
    final stored = value is List<String> ? List<String>.of(value) : value;
    _values[key] = stored;

    _pending = _pending
        .then((_) async {
          final store = _store;

          if (store == null || _values[key] != stored) return;

          switch (stored) {
            case int number:
              await store.setInt(key, number);
            case List<String> list:
              await store.setStringList(key, list);
            default:
              throw ArgumentError.value(stored.runtimeType);
          }
        })
        .catchError((Object error) {
          debugPrint('Could not save $key: ${error.runtimeType}');
        });

    return _pending;
  }
}
