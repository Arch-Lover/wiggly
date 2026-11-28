'use strict';

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import Cursor from './cursor.js';

const extensionDir = () => GLib.path_get_dirname(import.meta.url.slice(7));

export default class Effect extends St.Icon {
    static {
        GObject.registerClass(this);
    }

    constructor() {
        super();
        this.isHidden = true;
        this.magnifyDuration = 250;
        this.unmagnifyDuration = 150;
        this.unmagnifyDelay = 0;
        this.isWiggling = false;
        this._isInTransition = false;
        this.useTopLeftHotspot = false;
        this._hasCustomIcon = false;
        this.cursor = new Cursor();
        const [hotX, hotY] = this.cursor.hot;
        this._spriteSize = this.cursor.sprite ? this.cursor.sprite.get_width() : 24;
        this._systemHotspot = [hotX / this._spriteSize, hotY / this._spriteSize];
        this._hotspot = this._systemHotspot;

        // Timeout ID for removing delays
        this._unmagnifyDelayId = null;
    }

    set cursorSize(size) {
        this.icon_size = size;
        this._ratio = size / this._spriteSize;
    }

    set cursorPath(path) {
        this.gicon = Gio.Icon.new_for_string(path || GLib.build_filenamev([extensionDir(), 'icons', 'cursor.svg']));
        this._hasCustomIcon = Boolean(path);
    }

    move(x, y) {
        const [hotX, hotY] = this._hotspot;
        this.set_position(x - hotX * this.icon_size, y - hotY * this.icon_size);
    }

    magnify(x, y) {
        this._hotspot = this.useTopLeftHotspot && this._hasCustomIcon ? [0, 0] : this._systemHotspot;
        this.set_pivot_point(...this._hotspot);
        this.move(x, y);
        this.isWiggling = true;
        Main.uiGroup.add_child(this);
        if (this.isHidden) {
            this.cursor.hide();
        }
        this.remove_all_transitions();
        this.ease({
            duration: this.magnifyDuration,
            mode: Clutter.AnimationMode.EASE_IN_QUAD,
            scale_x: 1.0,
            scale_y: 1.0,
        });
    }

    unmagnify() {
        if (this._isInTransition) return;

        // --- IMPORTANT: Remove previous timeout if it exists ---
        if (this._unmagnifyDelayId) {
            GLib.Source.remove(this._unmagnifyDelayId); // Remove the existing timeout
            this._unmagnifyDelayId = null; // Reset the timeout ID
        }

        this._isInTransition = true;

        // Schedule the new timeout
        this._unmagnifyDelayId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this.unmagnifyDelay, () => {
            this.remove_all_transitions();
            this.ease({
                duration: this.unmagnifyDuration,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                scale_x: 1.0 / this._ratio,
                scale_y: 1.0 / this._ratio,
                onComplete: () => {
                    Main.uiGroup.remove_child(this);
                    if (this.isHidden) this.cursor.show();

                    this.isWiggling = false;
                    this._isInTransition = false;
                },
            });

            // Add the line to reset _unmagnifyDelayId and return SOURCE_REMOVE
            this._unmagnifyDelayId = null;
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        if (this._unmagnifyDelayId) {
            GLib.Source.remove(this._unmagnifyDelayId);
            this._unmagnifyDelayId = null;
        }
        this.remove_all_transitions();
        this.cursor.destroy();

        if (this.get_parent()) {
            Main.uiGroup.remove_child(this);
        }

        this.isWiggling = false;
        this._isInTransition = false;
        super.destroy();
    }
}
