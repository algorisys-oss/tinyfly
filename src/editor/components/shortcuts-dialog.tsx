import { Show, For } from 'solid-js'
import type { Component } from 'solid-js'
import { useEscapeClose } from '../utils/use-escape-close'
import './shortcuts-dialog.css'

interface ShortcutsDialogProps {
  isOpen: boolean
  onClose: () => void
}

interface ShortcutItem {
  keys: string[]
  description: string
}

interface ShortcutCategory {
  name: string
  shortcuts: ShortcutItem[]
}

const shortcutCategories: ShortcutCategory[] = [
  {
    name: 'General',
    shortcuts: [
      { keys: ['Ctrl', 'Z'], description: 'Undo' },
      { keys: ['Ctrl', 'Shift', 'Z'], description: 'Redo' },
      { keys: ['Ctrl', 'Y'], description: 'Redo (alternate)' },
      { keys: ['?'], description: 'Show keyboard shortcuts' },
    ],
  },
  {
    name: 'Steps',
    shortcuts: [
      { keys: ['M'], description: 'Add a step (marker) at the playhead' },
      { keys: ['['], description: 'Go to the previous step' },
      { keys: [']'], description: 'Go to the next step' },
      { keys: ['Delete'], description: 'Delete the selected step' },
    ],
  },
  {
    name: 'Selection',
    shortcuts: [
      { keys: ['Ctrl', 'A'], description: 'Select all elements' },
      { keys: ['Ctrl', 'Click'], description: 'Toggle multi-selection' },
      { keys: ['Esc'], description: 'Deselect all' },
    ],
  },
  {
    name: 'Elements',
    shortcuts: [
      { keys: ['Delete'], description: 'Delete selected element(s)' },
      { keys: ['Backspace'], description: 'Delete selected element(s)' },
      { keys: ['Ctrl', 'D'], description: 'Duplicate element' },
      { keys: ['Ctrl', 'C'], description: 'Copy element(s)' },
      { keys: ['Ctrl', 'X'], description: 'Cut element(s)' },
      { keys: ['Ctrl', 'V'], description: 'Paste element(s)' },
      { keys: ['Ctrl', 'G'], description: 'Group selected elements' },
      { keys: ['Ctrl', 'Shift', 'G'], description: 'Ungroup' },
    ],
  },
  {
    name: 'Transform',
    shortcuts: [
      { keys: ['\u2190', '\u2191', '\u2192', '\u2193'], description: 'Nudge element (1px)' },
      { keys: ['Shift', 'Arrow'], description: 'Nudge element (10px)' },
      { keys: ['Shift', 'Resize'], description: 'Proportionate resize' },
      { keys: ['Shift', 'Rotate'], description: 'Snap to 15\u00b0 increments' },
    ],
  },
  {
    name: 'View',
    shortcuts: [
      { keys: ['Ctrl', 'Wheel'], description: 'Zoom the stage at the cursor' },
      { keys: ['Ctrl', '+'], description: 'Zoom in' },
      { keys: ['Ctrl', '\u2212'], description: 'Zoom out' },
      { keys: ['Ctrl', '0'], description: 'Fit the stage' },
      { keys: ['Ctrl', '1'], description: 'Zoom to 100%' },
      { keys: ['Space', 'Drag'], description: 'Pan the stage (or middle-drag)' },
    ],
  },
  {
    name: 'Playback',
    shortcuts: [
      { keys: [','], description: 'Previous frame' },
      { keys: ['.'], description: 'Next frame' },
      { keys: ['I'], description: 'Set the play range start at the playhead' },
      { keys: ['O'], description: 'Set the play range end at the playhead' },
    ],
  },
]

export const ShortcutsDialog: Component<ShortcutsDialogProps> = (props) => {
  useEscapeClose(() => props.isOpen, () => props.onClose())

  const handleOverlayClick = (e: MouseEvent) => {
    if (e.target === e.currentTarget) {
      props.onClose()
    }
  }

  return (
    <Show when={props.isOpen}>
      <div class="shortcuts-dialog-overlay" onClick={handleOverlayClick}>
        <div class="shortcuts-dialog">
          <div class="shortcuts-dialog-header">
            <h2>Keyboard Shortcuts</h2>
            <button class="shortcuts-close-btn" onClick={props.onClose}>
              ×
            </button>
          </div>

          <div class="shortcuts-dialog-content">
            <For each={shortcutCategories}>
              {(category) => (
                <div class="shortcuts-category">
                  <h3 class="shortcuts-category-title">{category.name}</h3>
                  <div class="shortcuts-list">
                    <For each={category.shortcuts}>
                      {(shortcut) => (
                        <div class="shortcut-item">
                          <div class="shortcut-keys">
                            <For each={shortcut.keys}>
                              {(key, index) => (
                                <>
                                  <kbd class="shortcut-key">{key}</kbd>
                                  <Show when={index() < shortcut.keys.length - 1}>
                                    <span class="shortcut-separator">+</span>
                                  </Show>
                                </>
                              )}
                            </For>
                          </div>
                          <span class="shortcut-description">{shortcut.description}</span>
                        </div>
                      )}
                    </For>
                  </div>
                </div>
              )}
            </For>

            <div class="shortcuts-footer">
              <p class="shortcuts-hint">
                On Mac, use <kbd>Cmd</kbd> instead of <kbd>Ctrl</kbd>
              </p>
            </div>
          </div>
        </div>
      </div>
    </Show>
  )
}

export default ShortcutsDialog
