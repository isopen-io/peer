#!/usr/bin/env python3
# THE ICON OF SONDE ON LINUX: in the bar of the desktop, with a menu and a small widget. src/app.mjs starts it, says what to
# show (one JSON object a line) and hears one word at a time: open, explore, quit. It asks nothing of the machine itself.
import json
import os
import sys

try:
    import gi
    gi.require_version('Gtk', '3.0')
    from gi.repository import GLib, Gtk
except (ImportError, ValueError):
    sys.exit('The icon needs GTK for Python: install python3-gi and gir1.2-gtk-3.0 (Debian, Ubuntu), or python3-gobject and gtk3 (Fedora, Arch).')

INDICATOR = None
for name in ('AyatanaAppIndicator3', 'AppIndicator3'):
    try:
        gi.require_version(name, '0.1')
        INDICATOR = getattr(__import__('gi.repository', fromlist=[name]), name)
        break
    except (ImportError, ValueError, AttributeError):
        continue

ICON = sys.argv[1] if len(sys.argv) > 1 else 'utilities-system-monitor'
TONES = {'good': '#2f9e6b', 'warn': '#d08a1e', 'bad': '#d9443f', 'calm': '#7b8794'}
CSS = 'levelbar block { min-height: 6px; border-radius: 3px; }' + ''.join(f' levelbar.{k} block.filled {{ background: {v}; border-color: {v}; }}' for k, v in TONES.items())


def say(word):
    print(word, flush=True)


class Widget(Gtk.Window):
    """A small window that stays above the others, and is dragged by any part of it."""

    def __init__(self):
        super().__init__(title='Sonde')
        self.set_decorated(False)
        self.set_keep_above(True)
        self.set_skip_taskbar_hint(True)
        self.set_resizable(False)
        self.stick()
        self.box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=8, margin=14)
        around = Gtk.EventBox()
        around.add(self.box)
        around.connect('button-press-event', self.pressed)
        self.add(around)
        self.connect('delete-event', lambda *_: self.hide() or True)

    def pressed(self, _, event):
        if event.type == 5:  # two presses open the page
            say('open')
        elif event.button == 1:
            self.begin_move_drag(1, int(event.x_root), int(event.y_root), event.time)

    def show_state(self, state):
        for child in self.box.get_children():
            self.box.remove(child)
        title = Gtk.Label(xalign=0)
        title.set_markup(f"<b>{GLib.markup_escape_text(state['name'])}</b>")
        self.box.add(title)
        for g in state['gauges']:
            line = Gtk.Box(spacing=18)
            line.pack_start(Gtk.Label(label=g['name'], xalign=0), True, True, 0)
            line.pack_end(Gtk.Label(label=g['text'], xalign=1), False, False, 0)
            self.box.add(line)
            if g['part'] is not None:
                bar = Gtk.LevelBar(value=g['part'])
                bar.get_style_context().add_class(g['tone'] if g['tone'] in TONES else 'calm')
                bar.set_size_request(200, -1)
                self.box.add(bar)
        if self.get_visible():
            self.show_all()


class Icon:
    def __init__(self):
        style = Gtk.CssProvider()
        style.load_from_data(CSS.encode())
        screen = Gtk.Window().get_screen()
        Gtk.StyleContext.add_provider_for_screen(screen, style, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        self.widget = Widget()
        self.menu = Gtk.Menu()
        self.lines = None
        self.kept = b''
        self.icon = None
        self.fill({'name': 'Sonde', 'gauges': [], 'looks': [], 'more': 0, 'waits': False})
        if INDICATOR:
            self.icon = INDICATOR.Indicator.new('sonde', ICON, INDICATOR.IndicatorCategory.HARDWARE)
            self.icon.set_status(INDICATOR.IndicatorStatus.ACTIVE)
            self.icon.set_title('Sonde')
            self.icon.set_menu(self.menu)
        else:
            # Without the library of the bar, the widget is the whole application.
            print('No icon in the bar: install gir1.2-ayatanaappindicator3-0.1, or libayatana-appindicator-gtk3. The widget is shown instead.', file=sys.stderr, flush=True)
            self.widget.connect('destroy', lambda *_: say('quit'))
            self.toggle()

    def entry(self, words, does=None):
        item = Gtk.MenuItem(label=words)
        if does:
            item.connect('activate', lambda *_: does())
        else:
            item.set_sensitive(False)
        self.menu.append(item)

    def toggle(self):
        if self.widget.get_visible():
            self.widget.hide()
        else:
            self.widget.show_all()

    def fill(self, state):
        lines = [f"{g['name']}: {g['text']}" for g in state['gauges']]
        looks = state['looks'] + ([f"and {state['more']} more"] if state['more'] else [])
        # A menu that is open is not made again under the hand.
        if self.menu.get_visible() or (lines, looks) == self.lines:
            return
        self.lines = (lines, looks)
        for child in self.menu.get_children():
            self.menu.remove(child)
        self.entry('Open Sonde', lambda: say('open'))
        self.entry('Explore', lambda: say('explore'))
        self.entry('Widget', self.toggle)
        for part in (lines, looks):
            if part:
                self.menu.append(Gtk.SeparatorMenuItem())
            for text in part:
                self.entry(text if len(text) < 80 else text[:79] + '…')
        self.menu.append(Gtk.SeparatorMenuItem())
        self.entry('Quit', lambda: say('quit'))
        self.menu.show_all()

    def heard(self, source, condition):
        read = os.read(0, 65536)
        if not read:  # who started it is gone
            Gtk.main_quit()
            return False
        *lines, self.kept = (self.kept + read).split(b'\n')
        try:
            state = json.loads(lines[-1])
        except (IndexError, ValueError):
            return True
        self.fill(state)
        self.widget.show_state(state)
        if state.get('widget') and not self.widget.get_visible():
            self.toggle()
        if self.icon and hasattr(self.icon, 'set_label'):
            self.icon.set_label('!' if state['waits'] else '', '!')
        return True


if not Gtk.init_check([])[0]:
    sys.exit('The icon needs a desktop: no screen answers here.')
app = Icon()
GLib.io_add_watch(0, GLib.PRIORITY_DEFAULT, GLib.IO_IN | GLib.IO_HUP, app.heard)
Gtk.main()
