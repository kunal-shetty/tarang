package app.tarang;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Every message here is made up. */
public class PrivacyFilterTest {

    private static final String[] PRIVATE = {
        "482913 is your OTP for login. Do not share it.",
        "Your verification code is 4821",
        "G-482913 is your Google verification code.",
        "Use 48 29 13 to sign in. Your code expires soon. 4829",
        "482913",
        "4 8 2 9 1 3 7 7 1",
        "Your code: 482 913",
        "आपका ओटीपी ४८२९१३ है",
        "आपका कोड ४८२१ है",
        "ＯＴＰ 4821",
        "O\u200BTP is 4821",
        "WiFi password is sunrise",
        "My ATM pin is 4821",
        "Rs.2,500 debited from A/c XX1234 on 25-12-26",
        "INR 40,000.00 credited to your account",
        "Avl Bal: Rs 12,340.50",
        "You paid ₹450 to Sharma Stores",
        "₹1,200 received from Rahul",
        "Payment of 500/- successful",
        "Your card ending 4821 was used",
        "Card **4821 used at a shop",
        "4111 1111 1111 1111",
        "Transfer to 50100234567891 please",
        "UPI request from Rahul",
        "आपके खाते में ₹5000 जमा हुए",
        "Your salary of Rs 40000 is here",
        "Your EMI is due tomorrow",
    };

    private static final String[] NEWS = {
        "Bhai match shaam 6 baje hai. Ball tu laa raha hai na?",
        "घरी येताना दूध आणि कोथिंबीर घेऊन ये.",
        "Review moved from 3 PM to 4:30 PM today. Same meeting link.",
        "Your order is arriving between 7 PM and 8 PM.",
        "कल सुबह 10 से 12 बजे तक पानी नहीं आएगा।",
        "Neha and 14 others liked your photo.",
        "Weekend sale! Flat 60% off on shoes.",
        "Happy new year 2027!",
        "Call me on 98765 43210 when free",
        "Train 12951 leaves at 17:00",
        "The spinning wheel is broken",
        "Tickets are Rs 300 each, should I book?",
    };

    @Test
    public void keepsPrivateMessagesOnThePhone() {
        for (String text : PRIVATE) assertTrue(text, PrivacyFilter.isPrivate("Sender", text));
    }

    @Test
    public void checksTheSenderToo() {
        assertTrue(PrivacyFilter.isPrivate("OTP service", "See the app for details"));
    }

    @Test
    public void letsOrdinaryNewsThrough() {
        for (String text : NEWS) assertFalse(text, PrivacyFilter.isPrivate("Sender", text));
    }

    @Test
    public void takesOutWaysToReachPeople() {
        assertEquals("Call me on when free", PrivacyFilter.scrub("Call me on +91 98765 43210 when free"));
        assertEquals("Notes: and", PrivacyFilter.scrub("Notes: https://example.com/a?b=c and me@example.com"));
        assertEquals("", PrivacyFilter.scrub("+91 98765 43210"));
        assertEquals("Review at 4:30 PM", PrivacyFilter.scrub("Review at 4:30 PM"));
    }

    @Test
    public void neverOffersMoneyOrPasswordApps() {
        String[][] blocked = {
            {"com.phonepe.app", "PhonePe"}, {"net.one97.paytm", "Paytm"},
            {"com.google.android.apps.nbu.paisa.user", "Google Pay"}, {"in.org.npci.upiapp", "BHIM"},
            {"com.example.mobile", "Sunrise Bank"}, {"com.google.android.apps.authenticator2", "Authenticator"},
            {"com.x8bit.bitwarden", "Bitwarden"}, {"com.dreamplug.androidapp", "CRED"},
        };
        for (String[] app : blocked) assertTrue(app[1], PrivacyFilter.isBlockedApp(app[0], app[1]));
        String[][] allowed = {
            {"com.whatsapp", "WhatsApp"}, {"com.google.android.gm", "Gmail"}, {"com.discord", "Discord"},
            {"com.instagram.android", "Instagram"}, {"com.google.android.calendar", "Calendar"},
        };
        for (String[] app : allowed) assertFalse(app[1], PrivacyFilter.isBlockedApp(app[0], app[1]));
    }
}
