// Tests the Android app's LAN sockets (android/.../LanCore.java) on a computer: two cores on one machine find
// each other by broadcast, one hosts, the other connects, and lines go both ways. No Android needed:
//   javac -d /tmp/lancore android/app/src/main/java/com/divinegigas/kingsroad/LanCore.java tools/test/LanCoreCheck.java
//   java -cp /tmp/lancore LanCoreCheck
import com.divinegigas.kingsroad.LanCore;

import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

public class LanCoreCheck {
    static int fails = 0;
    static void check(boolean ok, String what) { System.out.println((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; }

    static class Ears implements LanCore.Listener {
        final BlockingQueue<String> got = new LinkedBlockingQueue<>();
        public void onPacket(String data, String addr) { got.add("packet " + data); }
        public void onConn(int id, String addr) { got.add("conn " + id); }
        public void onMessage(int id, String data) { got.add("message " + id + " " + data); }
        public void onClosed(int id) { got.add("closed " + id); }
        String waitFor(String start) throws InterruptedException {
            long end = System.currentTimeMillis() + 5000;
            while (System.currentTimeMillis() < end) {
                String s = got.poll(100, TimeUnit.MILLISECONDS);
                if (s != null && s.startsWith(start)) return s;
            }
            return null;
        }
    }

    public static void main(String[] args) throws Exception {
        Ears ea = new Ears(), eb = new Ears();
        LanCore a = new LanCore(ea), b = new LanCore(eb);
        List<String> addrs = a.start(47820);
        b.start(47820);
        System.out.println("this machine: " + addrs);
        a.broadcast("{\"t\":\"here\",\"from\":\"a\"}");
        check(eb.waitFor("packet {\"t\":\"here\",\"from\":\"a\"}") != null, "B hears A's broadcast");
        check(ea.waitFor("packet {\"t\":\"here\",\"from\":\"a\"}") != null, "A hears its own too (the page ignores its own id)");
        int port = a.listen(47821);
        check(port >= 47821 && port <= 47830, "A listens on " + port);
        int bc = b.connect("127.0.0.1", port);
        String conn = ea.waitFor("conn ");
        check(conn != null, "A sees B connect");
        int ac = Integer.parseInt(conn.split(" ")[1]);
        b.send(bc, "{\"t\":\"hello\"}");
        check(("message " + ac + " {\"t\":\"hello\"}").equals(ea.waitFor("message ")), "B's hello reaches A");
        a.send(ac, "{\"t\":\"start\",\"moves\":[\"e2e4\"]}");
        check(("message " + bc + " {\"t\":\"start\",\"moves\":[\"e2e4\"]}").equals(eb.waitFor("message ")), "A's answer reaches B");
        LanCore c = new LanCore(new Ears());
        int port2 = c.listen(47821);
        check(port2 != port, "a second host on the same machine takes the next port (" + port2 + ")");
        c.stop();
        a.close(ac);
        check(eb.waitFor("closed " + bc) != null, "B sees the game close");
        a.stop(); b.stop();
        System.out.println(fails == 0 ? "no errors" : "ERRORS: " + fails);
        System.exit(fails == 0 ? 0 : 1);
    }
}
