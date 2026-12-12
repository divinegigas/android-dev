package com.divinegigas.kingsroad;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The sockets behind LAN play, in plain Java (no Android classes, so it can be built and tested on a
 * computer: see tools/test/LanCoreCheck.java). KingsroadLanPlugin passes everything between this and the
 * page (www/net.js), which does all the game logic; here are only the pipes:
 *  - UDP on one port (47820): broadcasts to every network this phone is on (wifi, or its own hotspot) and to
 *    255.255.255.255, and hears everyone else's.
 *  - TCP: a listening socket for the host (the asked port, or the next free one up to 9 above), and
 *    connections that carry one line of text per message.
 */
public class LanCore {
    public interface Listener {
        void onPacket(String data, String addr);
        void onConn(int id, String addr);
        void onMessage(int id, String data);
        void onClosed(int id);
    }

    private static final int MAX_PACKET = 4096;
    private static final int MAX_LINE = 64 * 1024;

    private final Listener listener;
    private final ExecutorService sender = Executors.newSingleThreadExecutor();
    private final Map<Integer, Socket> conns = new ConcurrentHashMap<>();
    private final AtomicInteger nextId = new AtomicInteger(1);
    private volatile DatagramSocket udp;
    private volatile ServerSocket server;
    private volatile int udpPort;

    public LanCore(Listener listener) { this.listener = listener; }

    /** Opens the UDP port and starts listening for broadcasts. Returns this device's IPv4 addresses. */
    public synchronized List<String> start(int port) throws IOException {
        if (udp == null) {
            DatagramSocket s = new DatagramSocket(null);
            s.setReuseAddress(true);
            s.setBroadcast(true);
            s.bind(new InetSocketAddress(port));
            udp = s;
            udpPort = port;
            final DatagramSocket sock = s;
            Thread t = new Thread(() -> {
                byte[] buf = new byte[MAX_PACKET];
                while (!sock.isClosed()) {
                    try {
                        DatagramPacket p = new DatagramPacket(buf, buf.length);
                        sock.receive(p);
                        if (p.getLength() >= MAX_PACKET) continue;
                        String data = new String(p.getData(), p.getOffset(), p.getLength(), StandardCharsets.UTF_8);
                        listener.onPacket(data, p.getAddress().getHostAddress());
                    } catch (IOException e) {
                        if (sock.isClosed()) return;
                    } catch (RuntimeException e) {
                        // a bad packet: ignore it
                    }
                }
            }, "lan-udp");
            t.setDaemon(true);
            t.start();
        }
        return addresses();
    }

    /** Closes everything. */
    public synchronized void stop() {
        if (udp != null) { udp.close(); udp = null; }
        unlisten();
        for (Integer id : new ArrayList<>(conns.keySet())) close(id);
    }

    /** Sends one broadcast to every network this device is on. */
    public void broadcast(final String data) {
        final DatagramSocket s = udp;
        if (s == null) return;
        final byte[] b = data.getBytes(StandardCharsets.UTF_8);
        if (b.length >= MAX_PACKET) return;
        sender.execute(() -> {
            for (InetAddress to : broadcastTargets()) {
                try { s.send(new DatagramPacket(b, b.length, to, udpPort)); } catch (IOException e) { /* that network is down */ }
            }
        });
    }

    /** Hosts: listens for a player. Tries the port asked for, then the next 9. Returns the port. */
    public synchronized int listen(int port) throws IOException {
        unlisten();
        IOException last = null;
        for (int p = port; p <= port + 9; p++) {
            try {
                ServerSocket ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new InetSocketAddress(p));
                server = ss;
                final ServerSocket srv = ss;
                Thread t = new Thread(() -> {
                    while (!srv.isClosed()) {
                        try { adopt(srv.accept(), true); } catch (IOException e) { if (srv.isClosed()) return; }
                    }
                }, "lan-accept");
                t.setDaemon(true);
                t.start();
                return p;
            } catch (IOException e) { last = e; }
        }
        throw last != null ? last : new IOException("no free port");
    }

    public synchronized void unlisten() {
        if (server != null) { try { server.close(); } catch (IOException e) { /* closed */ } server = null; }
    }

    /** Joins a game. Blocks up to 5 seconds; call it off the main thread. Returns the connection's id. */
    public int connect(String addr, int port) throws IOException {
        Socket s = new Socket();
        s.connect(new InetSocketAddress(addr, port), 5000);
        return adopt(s, false);
    }

    /** Sends one message (one line) on a connection. */
    public void send(final int id, final String data) {
        final Socket s = conns.get(id);
        if (s == null) return;
        final byte[] b = (data.replace('\n', ' ') + "\n").getBytes(StandardCharsets.UTF_8);
        sender.execute(() -> {
            try { OutputStream o = s.getOutputStream(); o.write(b); o.flush(); } catch (IOException e) { close(id); }
        });
    }

    public void close(int id) {
        Socket s = conns.remove(id);
        if (s == null) return;
        try { s.close(); } catch (IOException e) { /* closed */ }
        listener.onClosed(id);
    }

    private int adopt(final Socket s, boolean incoming) throws IOException {
        s.setTcpNoDelay(true);
        final int id = nextId.getAndIncrement();
        conns.put(id, s);
        if (incoming) listener.onConn(id, s.getInetAddress().getHostAddress());
        Thread t = new Thread(() -> {
            try {
                BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8));
                StringBuilder line = new StringBuilder();
                int ch;
                while ((ch = in.read()) >= 0) {
                    if (ch == '\n') { listener.onMessage(id, line.toString()); line.setLength(0); }
                    else if (line.length() < MAX_LINE) line.append((char) ch);
                    else break; // far too long: not one of ours
                }
            } catch (IOException e) {
                // closed
            }
            close(id);
        }, "lan-conn-" + id);
        t.setDaemon(true);
        t.start();
        return id;
    }

    /** This device's IPv4 addresses (not loopback). */
    public static List<String> addresses() {
        List<String> out = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    if (ia.getAddress() instanceof Inet4Address) out.add(ia.getAddress().getHostAddress());
                }
            }
        } catch (IOException e) { /* no networks */ }
        return out;
    }

    /** Where broadcasts go: each network's broadcast address (wifi, a hotspot this phone runs), and the all-ones one. */
    static Set<InetAddress> broadcastTargets() {
        Set<InetAddress> out = new LinkedHashSet<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    if (ia.getBroadcast() != null) out.add(ia.getBroadcast());
                }
            }
        } catch (IOException e) { /* no networks */ }
        try { out.add(InetAddress.getByName("255.255.255.255")); } catch (IOException e) { /* can't happen */ }
        try { out.add(InetAddress.getByName("127.255.255.255")); } catch (IOException e) { /* can't happen */ }
        return out;
    }
}
