package expo.modules.proofhabitalarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/** Native, persisted alarm state. No JS/server is needed to fire, dismiss or snooze. */
public final class AlarmEngine {
  static final String FIRE = "proofhabit.alarm.FIRE";
  static final String CHANNEL = "proofhabit-ringing-alarm";
  static final String CHANGED = "proofhabit.alarm.CHANGED";
  static SharedPreferences prefs(Context c) { return c.createDeviceProtectedStorageContext().getSharedPreferences("proofhabit-alarms", Context.MODE_PRIVATE); }
  static JSONObject records(Context c) throws Exception { return new JSONObject(prefs(c).getString("records", "{}")); }
  static void save(Context c, JSONObject records) {
    if (!prefs(c).edit().putString("records", records.toString()).commit()) throw new IllegalStateException("Could not save alarm state");
  }
  static AlarmManager manager(Context c) { return (AlarmManager)c.getSystemService(Context.ALARM_SERVICE); }
  static boolean allowed(Context c) { return Build.VERSION.SDK_INT < 31 || manager(c).canScheduleExactAlarms(); }
  static Intent receiverIntent(Context c, String id, String action) {
    return new Intent(c, AlarmReceiver.class).setAction(action)
      .setData(Uri.parse("proofhabit-alarm://action/" + Uri.encode(id) + "/" + Uri.encode(action))).putExtra("id", id);
  }
  static PendingIntent fireIntent(Context c, String id) {
    return PendingIntent.getBroadcast(c, 0, receiverIntent(c,id,FIRE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  static PendingIntent actionIntent(Context c, String id, String action) {
    return PendingIntent.getBroadcast(c, 0, receiverIntent(c,id,action), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  static PendingIntent screenIntent(Context c, String id, String action) {
    Intent intent = new Intent(c, AlarmActivity.class).setData(Uri.parse("proofhabit-alarm://screen/"+Uri.encode(id)+"/"+action))
      .putExtra("id",id).putExtra("action",action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(c,0,intent,PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  static void schedule(Context c, String id, JSONObject r) throws Exception {
    if (r.optBoolean("pendingComplete")) { manager(c).cancel(fireIntent(c,id)); prefs(c).edit().remove("scheduled:"+id).commit(); return; }
    long next = r.optLong("next");
    if (next <= 0) { manager(c).cancel(fireIntent(c,id)); prefs(c).edit().remove("scheduled:"+id).commit(); return; }
    try {
      if (!allowed(c)) throw new IllegalStateException("Enable Alarms & reminders access in ProofHabit Settings to use ringing alarms.");
      manager(c).setAlarmClock(new AlarmManager.AlarmClockInfo(Math.max(next,System.currentTimeMillis()+500),screenIntent(c,id,"show")),fireIntent(c,id));
      if(prefs(c).getLong("scheduled:"+id,0)!=next)prefs(c).edit().putLong("scheduled:"+id,next).commit();
    } catch(Exception e) { prefs(c).edit().remove("scheduled:"+id).commit(); throw e; }
  }
  public static synchronized String status(Context c) throws Exception {
    JSONObject all=records(c); JSONArray names=all.names(), rows=new JSONArray();
    if(names!=null)for(int i=0;i<names.length();i++) {
      String id=names.getString(i); JSONObject r=all.getJSONObject(id);
      long next=r.optLong("next");
      rows.put(new JSONObject().put("id",id).put("occurrenceId",r.optString("occurrenceId"))
        .put("title",r.optString("title","ProofHabit alarm")).put("next",next)
        .put("fingerprint",r.optString("fingerprint"))
        .put("registered",next>0&&allowed(c)&&prefs(c).getLong("scheduled:"+id,0)==next)
        .put("ringing",r.optBoolean("ringing")).put("pendingComplete",r.optBoolean("pendingComplete"))
        .put("snoozed",r.optBoolean("nativeSnooze")).put("interval",r.optLong("interval")));
    }
    return new JSONObject().put("rows",rows).put("lastFiredAt",prefs(c).getLong("lastFiredAt",0))
      .put("lastRestoredAt",prefs(c).getLong("lastRestoredAt",0)).toString();
  }
  static long next(JSONObject r, long now) {
    return AlarmTiming.next(r.optLong("anchor"),r.optLong("interval"),now,r.optInt("quietStart",-1),r.optInt("quietEnd",-1),r.optString("zone","UTC"));
  }
  public static synchronized int reconcile(Context c, String json) throws Exception {
    JSONObject input = new JSONObject(json);
    JSONArray desired = input.getJSONArray("plans"), aliveList=input.getJSONArray("alive");
    Set<String> alive=new HashSet<>();
    for(int i=0;i<aliveList.length();i++)alive.add(aliveList.getString(i));
    if (desired.length() > 200) throw new IllegalArgumentException("Too many alarms");
    JSONObject all = records(c);
    Set<String> ids = new HashSet<>();
    for (int i=0;i<desired.length();i++) {
      JSONObject incoming=desired.getJSONObject(i);
      String id=incoming.getString("id");
      if (!id.startsWith("ph:")) throw new IllegalArgumentException("Invalid alarm identifier");
      ids.add(id);
      JSONObject old=all.optJSONObject(id);
      if (old != null && old.optString("fingerprint").equals(incoming.getString("fingerprint"))) continue;
      manager(c).cancel(fireIntent(c,id));
      if(old==null&&incoming.optBoolean("catchUp")&&incoming.optLong("anchor")<=System.currentTimeMillis())incoming.put("anchor",System.currentTimeMillis()+1000);
      incoming.put("next",next(incoming,System.currentTimeMillis()));
      incoming.put("ringing",false);
      mergeRingState(old,incoming);
      all.put(id,incoming);
    }
    JSONArray names=all.names();
    if(names!=null) for(int i=0;i<names.length();i++) {
      String id=names.getString(i);
      if(id.startsWith("ph:")&&!ids.contains(id)&&!preserveUnfinishedRing(all.getJSONObject(id),alive)) { manager(c).cancel(fireIntent(c,id)); all.remove(id); }
      else if(id.startsWith("ph:")&&!ids.contains(id))updatePresentation(all.getJSONObject(id),input.optJSONObject("presentation"));
    }
    save(c,all);
    changed(c);
    int count=0;
    for(String id:ids) { JSONObject r=all.getJSONObject(id); schedule(c,id,r); if(r.optLong("next")>0&&!r.optBoolean("pendingComplete"))count++; }
    return count;
  }
  public static synchronized long test(Context c) throws Exception {
    if(!allowed(c)) throw new IllegalStateException("Enable Alarms & reminders access in Settings first.");
    long time=System.currentTimeMillis()+5000;
    JSONObject all=records(c),r=new JSONObject();
    manager(c).cancel(fireIntent(c,"ph-alarm-test-two"));all.remove("ph-alarm-test-two");
    r.put("id","ph-alarm-test").put("title","ProofHabit alarm test").put("anchor",time).put("interval",0)
      .put("next",time).put("snooze",1).put("proof",false).put("test",true).put("ringing",false);
    manager(c).cancel(fireIntent(c,"ph-alarm-test"));all.put("ph-alarm-test",r);save(c,all);changed(c);schedule(c,"ph-alarm-test",r);return time;
  }
  static boolean preserveUnfinishedRing(JSONObject r,Set<String> alive){
    return alive.contains(r.optString("occurrenceId"))&&(r.optBoolean("ringing")||r.optBoolean("pendingComplete")||r.optBoolean("nativeSnooze"));
  }
  static void updatePresentation(JSONObject r,JSONObject presentation)throws Exception {
    JSONObject label=presentation==null?null:presentation.optJSONObject(r.optString("occurrenceId"));
    if(label!=null)for(String field:new String[]{"title","detail","hideLockScreen"})r.put(field,label.get(field));
  }
  public static synchronized long testPair(Context c)throws Exception {
    long at=test(c);JSONObject all=records(c);JSONObject first=all.getJSONObject("ph-alarm-test");
    first.put("title","Test habit 1");JSONObject second=new JSONObject(first.toString()).put("id","ph-alarm-test-two").put("title","Test habit 2");
    all.put("ph-alarm-test-two",second);save(c,all);schedule(c,"ph-alarm-test-two",second);changed(c);return at;
  }
  static void mergeRingState(JSONObject old,JSONObject incoming)throws Exception {
    // JS acknowledging a native snooze changes its fingerprint, not the actual timer.
    // Preserve a ring already in progress; genuine timing edits still stop it.
    if(old!=null&&old.optLong("anchor")==incoming.optLong("anchor")&&old.optLong("interval")==incoming.optLong("interval")) {
      incoming.put("ringing",old.optBoolean("ringing"));
      incoming.put("firedAt",old.optLong("firedAt"));
      incoming.put("pendingComplete",old.optBoolean("pendingComplete"));
    }
  }
  public static synchronized void fire(Context c, String id) throws Exception {
    JSONObject all=records(c),r=all.optJSONObject(id);
    if(r==null||r.optBoolean("pendingComplete")) return;
    long now=System.currentTimeMillis();
    // Ignore a replaced/cancelled intent which raced with an edit or snooze.
    if(r.optLong("next")<=0||r.optLong("next")>now+1000) return;
    if(!r.optBoolean("ringing"))r.put("firedAt",now);
    r.put("ringing",true).put("next",r.optLong("interval")>0?next(r,now):0);
    prefs(c).edit().putLong("lastFiredAt",now).commit();
    save(c,all);schedule(c,id,r);
    changed(c);
    Intent service=new Intent(c,AlarmService.class);
    if(Build.VERSION.SDK_INT>=26)c.startForegroundService(service);else c.startService(service);
  }
  public static synchronized JSONObject ringing(Context c) throws Exception {
    JSONArray rows=ringingList(records(c));return rows.length()>0?rows.getJSONObject(0):null;
  }
  public static synchronized JSONArray ringingAll(Context c)throws Exception { return ringingList(records(c)); }
  static JSONArray ringingList(JSONObject all)throws Exception {
    java.util.ArrayList<JSONObject> rows=new java.util.ArrayList<>();JSONArray names=all.names();
    if(names!=null)for(int i=0;i<names.length();i++){JSONObject r=all.getJSONObject(names.getString(i));if(r.optBoolean("ringing")&&!r.optBoolean("pendingComplete"))rows.add(r);}
    rows.sort(java.util.Comparator.comparingLong((JSONObject r)->r.optLong("firedAt")).thenComparing(r->r.optString("id")));
    return new JSONArray(rows);
  }
  static String displayTitle(Context c,JSONObject r) {
    android.app.KeyguardManager keyguard=(android.app.KeyguardManager)c.getSystemService(Context.KEYGUARD_SERVICE);
    return r.optBoolean("hideLockScreen")&&keyguard.isDeviceLocked()?"ProofHabit alarm":r.optString("title","ProofHabit alarm");
  }
  public static synchronized JSONObject record(Context c,String id) throws Exception { return records(c).optJSONObject(id); }
  static void enqueue(Context c,JSONObject event)throws Exception {
    JSONArray events=new JSONArray(prefs(c).getString("actions","[]"));events.put(event);
    if(!prefs(c).edit().putString("actions",events.toString()).commit())throw new IllegalStateException("Could not save alarm action");
  }
  public static synchronized void action(Context c,String id,String action)throws Exception {
    JSONObject all=records(c),r=all.optJSONObject(id);if(r==null||!r.optBoolean("ringing"))return;
    long now=System.currentTimeMillis();
    JSONObject event=new JSONObject().put("token",UUID.randomUUID().toString()).put("occurrenceId",r.optString("occurrenceId")).put("action",action).put("at",now);
    if(action.equals("snooze")) {
      long at=now+Math.max(1,r.optInt("snooze",10))*60000L;
      r.put("anchor",at).put("next",AlarmTiming.quiet(at,r.optInt("quietStart",-1),r.optInt("quietEnd",-1),r.optString("zone","UTC")));
      r.put("nativeSnooze",true);
      event.put("fireAt",at);
      if(!r.optBoolean("test"))enqueue(c,event);
    }else if(action.equals("complete")&&!r.optBoolean("proof")&&!r.optBoolean("test")) {
      // Suppress repeats while the app commits completion to the encrypted database.
      enqueue(c,event);r.put("pendingComplete",true).put("next",0);
    }else if(action.equals("open")&&!r.optBoolean("test"))enqueue(c,event);
    else if(!action.equals("dismiss"))return;
    r.put("ringing",false);
    if(r.optBoolean("test")&&!action.equals("snooze"))all.remove(id);
    save(c,all);schedule(c,id,r);changed(c);
  }
  public static synchronized String actions(Context c){return prefs(c).getString("actions","[]");}
  public static synchronized void acknowledge(Context c,String token)throws Exception {
    JSONArray old=new JSONArray(actions(c)),remaining=new JSONArray();
    for(int i=0;i<old.length();i++)if(!old.getJSONObject(i).getString("token").equals(token))remaining.put(old.get(i));
    if(!prefs(c).edit().putString("actions",remaining.toString()).commit())throw new IllegalStateException("Could not acknowledge alarm action");
  }
  public static synchronized void restore(Context c,boolean resetRing)throws Exception {
    JSONObject all=records(c);JSONArray names=all.names();
    if(names!=null)for(int i=0;i<names.length();i++) { String id=names.getString(i);JSONObject r=all.getJSONObject(id);
      if(resetRing)r.put("ringing",false);
      // Reboot never replays an old ring. Future snoozes and interval anchors survive.
      if(r.optLong("next")<=System.currentTimeMillis())r.put("next",next(r,System.currentTimeMillis()));
    }
    save(c,all);
    changed(c);
    if(allowed(c)&&names!=null)for(int i=0;i<names.length();i++){String id=names.getString(i);schedule(c,id,all.getJSONObject(id));}
    prefs(c).edit().putLong("lastRestoredAt",System.currentTimeMillis()).commit();
  }
  public static synchronized void cancelAll(Context c)throws Exception {
    JSONObject all=records(c);JSONArray names=all.names();
    if(names!=null)for(int i=0;i<names.length();i++)manager(c).cancel(fireIntent(c,names.getString(i)));
    prefs(c).edit().clear().commit();changed(c);
  }
  static void changed(Context c){
    AlarmService.refreshIfRunning();
    c.sendBroadcast(new Intent(CHANGED).setPackage(c.getPackageName()));
  }
  static void openApp(Context c){
    Intent launch=c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
    if(launch!=null)c.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP));
  }
}
