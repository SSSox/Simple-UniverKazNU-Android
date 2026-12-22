package com.univerflow.kaznu.ui

import android.animation.ObjectAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Space
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updateLayoutParams
import androidx.core.widget.TextViewCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.color.MaterialColors
import com.univerflow.kaznu.R
import com.univerflow.kaznu.domain.PinPolicy

/**
 * A full-screen PIN pad like a banking app: dots, an own numeric keypad (so no keyboard app sees the digits), an
 * optional biometric key and "forgot" link. It only collects digits; the owner decides what a PIN means.
 */
@SuppressLint("ViewConstructor")
internal class PinScreen(context: Context, private val describe: (Int) -> String) : FrameLayout(context), PinPad {
    private val digits = CharArray(PinPolicy.LENGTH)
    private var count = 0
    private var inputEnabled = true
    private var controlsEnabled = true
    private var succeeded = false
    private val clearDots = Runnable { paintDots() }
    private val density = resources.displayMetrics.density
    private fun dp(value: Int) = (value * density).toInt()

    private val title = TextView(context)
    private val subtitle = TextView(context)
    private val message = TextView(context)
    private val dotRow = LinearLayout(context)
    private val dotViews = ArrayList<View>()
    private val keys = ArrayList<MaterialButton>()
    private val biometricKey: MaterialButton
    private val backspaceKey: MaterialButton
    private val forgot = MaterialButton(context, null, androidx.appcompat.R.attr.borderlessButtonStyle)
    private val close = ImageButton(context)
    private val column = LinearLayout(context)
    private val badge = FrameLayout(context)
    private var fit: Fit? = null

    /** Sizes in dp. A shorter screen gets smaller keys and gaps, so the whole keypad stands on it without scrolling. */
    private enum class Fit(val height: Int, val top: Int, val bottom: Int, val badge: Int, val titleTop: Int, val hintLines: Int, val dotsTop: Int,
        val messageTop: Int, val messageBottom: Int, val key: Int, val gap: Int, val forgotTop: Int) {
        ROOMY(764, 48, 24, 64, 20, 2, 28, 12, 8, 84, 4, 8),
        MEDIUM(628, 24, 12, 48, 12, 2, 20, 8, 4, 72, 3, 4),
        TIGHT(0, 16, 8, 0, 0, 1, 16, 8, 4, 60, 3, 0)
    }

    override val isCloseable get() = close.isVisible
    override var onComplete: ((CharArray) -> Unit)? = null
    override var onBiometric: (() -> Unit)? = null
    override var onForgot: (() -> Unit)? = null
    override var onClose: (() -> Unit)? = null

    private val primary = MaterialColors.getColor(context, androidx.appcompat.R.attr.colorPrimary, Color.BLUE)
    private val onSurface = MaterialColors.getColor(context, com.google.android.material.R.attr.colorOnSurface, Color.BLACK)
    private val onSurfaceVariant = MaterialColors.getColor(context, com.google.android.material.R.attr.colorOnSurfaceVariant, Color.DKGRAY)
    private val keyFill = MaterialColors.getColor(context, com.google.android.material.R.attr.colorSurfaceContainerHigh, Color.LTGRAY)
    private val error = MaterialColors.getColor(context, androidx.appcompat.R.attr.colorError, Color.RED)
    private val success = MaterialColors.getColor(context, com.google.android.material.R.attr.colorTertiary, Color.GREEN)

    init {
        setBackgroundColor(MaterialColors.getColor(context, com.google.android.material.R.attr.colorSurface, Color.WHITE))
        isClickable = true; isFocusable = true
        // This marks only the pad itself; LockUi hides the views beside it, so nothing underneath is readable by an
        // accessibility service while this screen is up.
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
        column.orientation = LinearLayout.VERTICAL; column.gravity = Gravity.CENTER_HORIZONTAL
        badge.apply {
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(MaterialColors.getColor(context, com.google.android.material.R.attr.colorPrimaryContainer, Color.LTGRAY)) }
            addView(android.widget.ImageView(context).apply {
                setImageResource(R.drawable.ic_lock); scaleType = android.widget.ImageView.ScaleType.FIT_CENTER; importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
                imageTintList = ColorStateList.valueOf(MaterialColors.getColor(context, com.google.android.material.R.attr.colorOnPrimaryContainer, Color.BLACK))
            }, LayoutParams(dp(28), dp(28), Gravity.CENTER))
        }
        // What a tall screen has left goes above the words and, twice as much, above the keys: they end near the thumb.
        column.addView(Space(context), LinearLayout.LayoutParams(1, 0, 1f))
        column.addView(badge, LinearLayout.LayoutParams(0, 0))
        TextViewCompat.setTextAppearance(title, com.google.android.material.R.style.TextAppearance_Material3_HeadlineSmall)
        title.setTextColor(onSurface); title.gravity = Gravity.CENTER
        ViewCompat.setAccessibilityHeading(title, true)
        column.addView(title, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        TextViewCompat.setTextAppearance(subtitle, com.google.android.material.R.style.TextAppearance_Material3_BodyMedium)
        subtitle.setTextColor(onSurfaceVariant); subtitle.gravity = Gravity.CENTER
        column.addView(subtitle, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) })

        dotRow.orientation = LinearLayout.HORIZONTAL; dotRow.gravity = Gravity.CENTER
        dotRow.accessibilityLiveRegion = ACCESSIBILITY_LIVE_REGION_POLITE
        repeat(PinPolicy.LENGTH) {
            val dot = View(context)
            dotViews += dot; dotRow.addView(dot, LinearLayout.LayoutParams(dp(14), dp(14)).apply { marginStart = dp(8); marginEnd = dp(8) })
        }
        column.addView(dotRow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        TextViewCompat.setTextAppearance(message, com.google.android.material.R.style.TextAppearance_Material3_BodyMedium)
        message.gravity = Gravity.CENTER; message.minLines = 2; message.accessibilityLiveRegion = ACCESSIBILITY_LIVE_REGION_ASSERTIVE
        column.addView(message, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        biometricKey = key("", describe(R.string.lock_biometric_button)) { onBiometric?.invoke() }.apply { setIconResource(R.drawable.ic_fingerprint); iconGravity = MaterialButton.ICON_GRAVITY_TEXT_START; iconPadding = 0; iconSize = dp(30); iconTint = ColorStateList.valueOf(primary) }
        backspaceKey = key("", describe(R.string.lock_backspace)) { backspace() }.apply { setIconResource(R.drawable.ic_backspace); iconGravity = MaterialButton.ICON_GRAVITY_TEXT_START; iconPadding = 0; iconSize = dp(28); iconTint = ColorStateList.valueOf(onSurface) }
        val rows = listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"))
        val pad = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
        rows.forEach { row ->
            pad.addView(LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                row.forEach { digit -> addView(key(digit, digit) { add(digit[0]) }, cell()) }
            })
        }
        pad.addView(LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(biometricKey, cell()); addView(key("0", "0") { add('0') }, cell()); addView(backspaceKey, cell())
        })
        column.addView(Space(context), LinearLayout.LayoutParams(1, 0, 2f))
        column.addView(pad, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        forgot.setTextColor(primary); forgot.minHeight = dp(48)
        forgot.setOnClickListener { if (controlsEnabled) onForgot?.invoke() }
        column.addView(forgot, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        addView(ScrollView(context).apply { isFillViewport = true; isVerticalScrollBarEnabled = false; addView(column, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)) },
            LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        close.setImageResource(R.drawable.ic_close)
        close.setBackgroundResource(android.R.color.transparent); close.imageTintList = ColorStateList.valueOf(onSurface)
        close.setOnClickListener { if (controlsEnabled) onClose?.invoke() }
        addView(close, LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.START).apply { topMargin = dp(8); marginStart = dp(8) })
        ViewCompat.setOnApplyWindowInsetsListener(this) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        paintDots()
        use(Fit.ROOMY)
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        // The words grow with the phone's text size, the keys do not: about 130 dp of the heights in Fit is text.
        val room = (MeasureSpec.getSize(heightMeasureSpec) - paddingTop - paddingBottom) / density - (resources.configuration.fontScale - 1) * 130
        if (MeasureSpec.getMode(heightMeasureSpec) != MeasureSpec.UNSPECIFIED) use(Fit.entries.first { room >= it.height || it == Fit.TIGHT })
        super.onMeasure(widthMeasureSpec, heightMeasureSpec)
    }

    private fun use(next: Fit) {
        if (next == fit) return
        fit = next
        column.setPadding(dp(24), dp(next.top), dp(24), dp(next.bottom))
        badge.isVisible = next.badge > 0
        badge.updateLayoutParams<LinearLayout.LayoutParams> { width = dp(next.badge); height = dp(next.badge) }
        title.updateLayoutParams<LinearLayout.LayoutParams> { topMargin = dp(next.titleTop) }
        // The hint keeps its lines when empty, so the keypad does not jump between the steps.
        subtitle.minLines = next.hintLines
        dotRow.updateLayoutParams<LinearLayout.LayoutParams> { topMargin = dp(next.dotsTop) }
        message.updateLayoutParams<LinearLayout.LayoutParams> { topMargin = dp(next.messageTop); bottomMargin = dp(next.messageBottom) }
        keys.forEach { key ->
            key.cornerRadius = dp(next.key / 2)
            key.updateLayoutParams<LinearLayout.LayoutParams> { width = dp(next.key); height = dp(next.key); setMargins(dp(next.gap), dp(next.gap), dp(next.gap), dp(next.gap)) }
        }
        forgot.updateLayoutParams<LinearLayout.LayoutParams> { topMargin = dp(next.forgotTop) }
    }

    private fun cell() = LinearLayout.LayoutParams(0, 0)

    private fun key(label: String, description: String, action: () -> Unit) = MaterialButton(context, null, androidx.appcompat.R.attr.borderlessButtonStyle).apply {
        text = label; textSize = 28f; setTextColor(onSurface); contentDescription = description
        minWidth = 0; minimumWidth = 0; minHeight = 0; minimumHeight = 0
        insetTop = 0; insetBottom = 0; setPadding(0, 0, 0, 0)
        backgroundTintList = if (label.isEmpty()) ColorStateList.valueOf(Color.TRANSPARENT) else ColorStateList.valueOf(keyFill)
        setOnClickListener { if (inputEnabled) { performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); action() } }
        keys += this
    }

    /** Title, hint, and which extra controls are offered. */
    override fun configure(titleText: String, hint: String?, closeable: Boolean, biometric: Boolean, forgotText: String?) {
        Motion.text(title, titleText)
        subtitle.text = hint.orEmpty()
        close.isVisible = closeable; close.contentDescription = describe(R.string.lock_close)
        biometricKey.isVisible = biometric; biometricKey.isEnabled = biometric
        // The place stays so the zero does not move between screens.
        biometricKey.visibility = if (biometric) View.VISIBLE else View.INVISIBLE
        forgot.isVisible = forgotText != null; forgot.text = forgotText.orEmpty()
        showMessage(null)
    }

    override fun showMessage(text: String?, isError: Boolean) {
        message.accessibilityLiveRegion = ACCESSIBILITY_LIVE_REGION_ASSERTIVE
        message.text = text.orEmpty()
        message.setTextColor(if (isError) error else onSurfaceVariant)
    }

    override fun showCountdown(text: String, announce: Boolean) {
        // The line stays readable by touch; it only stops interrupting the screen reader on every tick.
        message.accessibilityLiveRegion = if (announce) ACCESSIBILITY_LIVE_REGION_ASSERTIVE else ACCESSIBILITY_LIVE_REGION_NONE
        message.text = text
        message.setTextColor(error)
    }

    override fun setInputEnabled(enabled: Boolean) {
        inputEnabled = enabled
        keys.forEach { Motion.dim(it, if (enabled) 1f else 0.4f) }
    }

    override fun setCloseEnabled(enabled: Boolean) {
        controlsEnabled = enabled
        close.isEnabled = enabled
        forgot.isEnabled = enabled
        Motion.dim(close, if (enabled) 1f else 0.4f)
        Motion.dim(forgot, if (enabled) 1f else 0.4f)
    }

    /** Empties the entered digits (nothing is kept anywhere). */
    override fun reset() { removeCallbacks(clearDots); digits.fill('\u0000'); count = 0; succeeded = false; paintDots() }

    /** The right PIN: every dot takes the success colour as the screen leaves, so the entry is seen to have worked. */
    override fun succeed() { removeCallbacks(clearDots); setInputEnabled(false); setCloseEnabled(false); succeeded = true; paintDots() }

    override fun shake() {
        performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS)
        if (!Motion.active) return
        ObjectAnimator.ofFloat(dotRow, View.TRANSLATION_X, 0f, -dp(14).toFloat(), dp(14).toFloat(), -dp(8).toFloat(), dp(8).toFloat(), 0f).apply { duration = 320 }.start()
    }

    private fun add(digit: Char) {
        if (count >= PinPolicy.LENGTH) return
        digits[count++] = digit
        paintDots()
        Motion.pop(dotViews[count - 1])
        if (count == PinPolicy.LENGTH) {
            val pin = digits.copyOf()
            digits.fill('\u0000'); count = 0
            onComplete?.invoke(pin)
            // The dots clear a moment after the last one fills, so the entry is seen to complete.
            removeCallbacks(clearDots)
            postDelayed(clearDots, 120)
        }
    }

    private fun backspace() { if (count > 0) { digits[--count] = '\u0000'; paintDots() } }

    private fun paintDots() {
        dotViews.forEachIndexed { index, dot ->
            dot.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                when {
                    succeeded -> setColor(success)
                    index < count -> setColor(primary)
                    else -> { setColor(Color.TRANSPARENT); setStroke(dp(2), onSurfaceVariant) }
                }
            }
        }
        dotRow.contentDescription = describe(R.string.lock_pin_progress).format(count, PinPolicy.LENGTH)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        // The drawer next to this screen consumes the insets, so they are read from the window itself.
        ViewCompat.getRootWindowInsets(this)?.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            ?.let { setPadding(it.left, it.top, it.right, it.bottom) }
    }

    override fun onDetachedFromWindow() { removeCallbacks(clearDots); digits.fill('\u0000'); count = 0; super.onDetachedFromWindow() }
}
