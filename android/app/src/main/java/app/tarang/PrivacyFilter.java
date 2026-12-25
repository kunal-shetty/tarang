package app.tarang;

import java.text.Normalizer;
import java.util.regex.Pattern;

/**
 * Decides, on the phone, what Tara may never see. It has no exceptions to its rule: when unsure,
 * drop the message.
 */
final class PrivacyFilter {

    private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;

    /** Codes, passwords and bank words that make a message private by themselves. */
    private static final Pattern SECRET = Pattern.compile(
            "\\b(otp|one[- ]?time (pass|code|pin)\\w*|m?pin|cvv|cvc|pass(word|code|key)s?|2fa"
                    + "|(verification|security|login|log-in|sign-in|access|auth\\w*|confirmation) code"
                    + "|debit(ed)?|credited|withdrawn|withdrawal|txn|neft|imps|rtgs|upi|ifsc|vpa|iban"
                    + "|a/c|ac no|acct?|bank account|account (no|number|balance)|net ?banking"
                    + "|(credit|debit|atm) card|card (no|number|ending)|ending (in|with)"
                    + "|(avl|avbl|available|closing|current|wallet)\\.? bal(ance)?|mini statement|emi|kyc)\\b"
                    + "|ओटीपी|ओ\\.?टी\\.?पी|पासवर्ड|पिन|सत्यापन|डेबिट|क्रेडिट|खाते|खाता|निकासी|बैंक|यूपीआई|ट्रांज",
            FLAGS);

    /** Everyday words that are private only next to an amount of money. */
    private static final Pattern MONEY_WORD = Pattern.compile(
            "\\b(paid|payment|received|sent|spent|transfer\\w*|refund\\w*|balance|transaction|deposit\\w*"
                    + "|salary|loan|purchase|bal)\\b|भुगतान|जमा|शेष|मिले|भेजे|पगार|वेतन",
            FLAGS);
    private static final Pattern AMOUNT = Pattern.compile(
            "(₹|\\brs\\b\\.?|\\binr\\b|\\$|€|£|रु\\.?|रुपये|रुपए)\\s*\\d|\\d\\s*(₹|\\brs\\b|\\binr\\b|रु|rupees|/-)",
            FLAGS);

    /** "Your code is 4821", in either order. */
    private static final Pattern CODE_WORD = Pattern.compile("\\b(code|verify|token)\\b|कोड", FLAGS);
    private static final Pattern SHORT_NUMBER = Pattern.compile("(?<!\\d)\\d{4,8}(?!\\d)");
    private static final Pattern SPLIT_CODE = Pattern.compile("(?<!\\d)\\d{3}[ -]\\d{3}(?![ -]?\\d)");
    private static final Pattern SIX_DIGITS = Pattern.compile("(?<![\\d,.])\\d{6}(?![\\d,])");
    private static final Pattern ONLY_NUMBER = Pattern.compile("\\W*([A-Z]{1,3}-)?\\d{4,}\\W*", FLAGS);
    /** XX1234, **1234 and similar. */
    private static final Pattern MASKED = Pattern.compile("[x*•]{2,}[ -]?\\d{2,}", FLAGS);

    private static final Pattern PHONE =
            Pattern.compile("(?<![\\d])(\\+?91[ -]?|0)?[6-9]\\d{4}[ -]?\\d{5}(?!\\d)|\\+\\d[\\d -]{7,14}\\d");
    /** Cards and accounts: 9 or more digits, perhaps in groups. */
    private static final Pattern LONG_NUMBER = Pattern.compile("(?<!\\d)\\d(?:[ -]?\\d){8,}(?!\\d)");
    private static final Pattern LINK =
            Pattern.compile("(https?://|www\\.)\\S+|\\b[\\w-]+(\\.[\\w-]+)*\\.(com|in|co|org|net|ly|me|io|app)(/\\S*)?\\b", FLAGS);
    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)*", FLAGS);

    /** Money, password and code apps, which can never be switched on. */
    private static final Pattern BLOCKED_APP = Pattern.compile(
            "bank|\\bpay|pay\\b|paisa|phonepe|paytm|\\bupi|upi\\b|npci|\\bbhim\\b|wallet|authenticat|password|passkey"
                    + "|bitwarden|lastpass|dashlane|keepass|\\botp|credit|\\bcred\\b|loan|demat|trading|zerodha|\\bkite\\b"
                    + "|groww|upstox|mutual ?fund|invest|insurance|crypto|coin|digilocker",
            FLAGS);

    private PrivacyFilter() {}

    static boolean isBlockedApp(String packageName, String label) {
        // Package names join words with dots and underscores.
        return BLOCKED_APP.matcher(packageName.replaceAll("[._]", " ")).find()
                || BLOCKED_APP.matcher(plain(label)).find();
    }

    /** True if the message must stay on the phone. */
    static boolean isPrivate(String sender, String message) {
        String text = plain(sender + "\n" + message);
        if (SECRET.matcher(text).find() || MASKED.matcher(text).find()) return true;
        if (MONEY_WORD.matcher(text).find() && AMOUNT.matcher(text).find()) return true;
        if (ONLY_NUMBER.matcher(plain(message)).matches()) return true;

        String withoutPhones = PHONE.matcher(text).replaceAll(" ");
        return LONG_NUMBER.matcher(withoutPhones).find()
                || SIX_DIGITS.matcher(withoutPhones).find()
                || SPLIT_CODE.matcher(withoutPhones).find()
                || (CODE_WORD.matcher(text).find() && SHORT_NUMBER.matcher(withoutPhones).find());
    }

    /** Takes out links, email addresses and phone numbers, which a bulletin never needs. */
    static String scrub(String text) {
        String clean = plain(text);
        clean = EMAIL.matcher(clean).replaceAll(" ");
        clean = LINK.matcher(clean).replaceAll(" ");
        clean = PHONE.matcher(clean).replaceAll(" ");
        return clean.replaceAll("[ \\t]+", " ").replaceAll(" ?\\n\\s*", "\n").trim();
    }

    /** One form for every way to write a letter or digit, so ४८२१ and fancy letters cannot slip by. */
    private static String plain(String text) {
        String normal = Normalizer.normalize(text, Normalizer.Form.NFKC);
        StringBuilder out = new StringBuilder(normal.length());
        for (int i = 0; i < normal.length(); ) {
            int c = normal.codePointAt(i);
            i += Character.charCount(c);
            if (Character.isDigit(c)) {
                out.append(Character.digit(c, 10));
            } else if (Character.getType(c) != Character.FORMAT || c == 0x200C || c == 0x200D) {
                // Hidden characters could split a word. Indian scripts need the two joiners.
                if (c != 0x200C && c != 0x200D || isIndian(out)) out.appendCodePoint(c);
            }
        }
        return out.toString();
    }

    private static boolean isIndian(CharSequence before) {
        if (before.length() == 0) return false;
        char last = before.charAt(before.length() - 1);
        return last >= 0x0900 && last <= 0x0D7F;
    }
}
