package com.divinegigas.kingsroad;

import android.content.Context;
import android.net.wifi.WifiManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.List;

/**
 * LAN play for the page (www/net.js): broadcasts to find players on the same wifi or hotspot, and TCP
 * connections to play. The sockets are in LanCore; this passes calls in and events out.
 *
 * Calls: start({ port }) → { addrs }, stop(), broadcast({ data }), listen({ port }) → { port }, unlisten(),
 * connect({ addr, port }) → { id }, send({ id, data }), close({ id }).
 * Events: packet { data, addr }, conn { id, addr }, message { id, data }, closed { id }.
 */
@CapacitorPlugin(name = "KingsroadLan")
public class KingsroadLanPlugin extends Plugin implements LanCore.Listener {
    private LanCore core;
    private WifiManager.MulticastLock lock;

    @Override
    public void load() { core = new LanCore(this); }

    @PluginMethod
    public void start(final PluginCall call) {
        final int port = call.getInt("port", 47820);
        new Thread(() -> {
            try {
                // many phones drop broadcasts to save battery unless an app holds this while it listens
                if (lock == null) {
                    WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                    if (wifi != null) { lock = wifi.createMulticastLock("kingsroad-lan"); lock.setReferenceCounted(false); }
                }
                if (lock != null) lock.acquire();
                List<String> addrs = core.start(port);
                JSObject r = new JSObject();
                r.put("addrs", new JSArray(addrs));
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Couldn't open the network: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        core.stop();
        if (lock != null && lock.isHeld()) lock.release();
        call.resolve();
    }

    @PluginMethod
    public void broadcast(PluginCall call) {
        core.broadcast(call.getString("data", ""));
        call.resolve();
    }

    @PluginMethod
    public void listen(final PluginCall call) {
        final int port = call.getInt("port", 47821);
        new Thread(() -> {
            try {
                JSObject r = new JSObject();
                r.put("port", core.listen(port));
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Couldn't open a game: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void unlisten(PluginCall call) {
        core.unlisten();
        call.resolve();
    }

    @PluginMethod
    public void connect(final PluginCall call) {
        final String addr = call.getString("addr", "");
        final int port = call.getInt("port", 47821);
        new Thread(() -> {
            try {
                JSObject r = new JSObject();
                r.put("id", core.connect(addr, port));
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Couldn't reach that game: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void send(PluginCall call) {
        core.send(call.getInt("id", 0), call.getString("data", ""));
        call.resolve();
    }

    @PluginMethod
    public void close(PluginCall call) {
        core.close(call.getInt("id", 0));
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        core.stop();
        if (lock != null && lock.isHeld()) lock.release();
    }

    // ---- events to the page
    @Override
    public void onPacket(String data, String addr) {
        JSObject e = new JSObject(); e.put("data", data); e.put("addr", addr);
        notifyListeners("packet", e);
    }

    @Override
    public void onConn(int id, String addr) {
        JSObject e = new JSObject(); e.put("id", id); e.put("addr", addr);
        notifyListeners("conn", e);
    }

    @Override
    public void onMessage(int id, String data) {
        JSObject e = new JSObject(); e.put("id", id); e.put("data", data);
        notifyListeners("message", e);
    }

    @Override
    public void onClosed(int id) {
        JSObject e = new JSObject(); e.put("id", id);
        notifyListeners("closed", e);
    }
}
