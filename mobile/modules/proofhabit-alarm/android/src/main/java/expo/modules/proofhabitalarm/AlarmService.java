package expo.modules.proofhabitalarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import org.json.JSONObject;
import org.json.JSONArray;

/** Looping alarm audio lives in a foreground service, independent of the JS app. */
public class AlarmService extends Service {
  private static volatile AlarmService running;
  private final Handler handler=new Handler(Looper.getMainLooper());
  private MediaPlayer player;
  private Vibrator vibrator;
  private AudioManager audio;
  private AudioFocusRequest focus;
  private String active;
  private boolean locked;
  private final Runnable lockCheck=new Runnable(){@Override public void run(){boolean current=((android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE)).isDeviceLocked();if(current!=locked){locked=current;refresh();}handler.postDelayed(this,1000);}};
  private final AudioAttributes attributes=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
  private final AudioManager.OnAudioFocusChangeListener focusListener=change->{
    if(player==null)return;
    try{if(change==AudioManager.AUDIOFOCUS_GAIN)player.start();else if(player.isPlaying())player.pause();}catch(IllegalStateException ignored){}
  };
  static void refreshIfRunning(){AlarmService service=running;if(service!=null)service.handler.post(service::refresh);}
  @Override public void onCreate(){super.onCreate();running=this;audio=(AudioManager)getSystemService(AUDIO_SERVICE);vibrator=(Vibrator)getSystemService(VIBRATOR_SERVICE);handler.postDelayed(lockCheck,1000);}
  @Override public int onStartCommand(Intent intent,int flags,int startId){refresh();return START_STICKY;}
  private void refresh(){
    try{
      JSONArray rows=AlarmEngine.ringingAll(this);
      JSONObject r=rows.length()>0?rows.getJSONObject(0):null;
      if(r==null){clearChildren();release();stopForeground(true);stopSelf();return;}
      String id=r.getString("id");
      NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
      if(Build.VERSION.SDK_INT>=26){
        NotificationChannel channel=new NotificationChannel(AlarmEngine.CHANNEL,"Ringing alarms",NotificationManager.IMPORTANCE_HIGH);
        channel.setSound(null,null);channel.enableVibration(false);channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);manager.createNotificationChannel(channel);
      }
      Notification.Builder builder=notification(r,true);
      if(rows.length()>1) {
        builder.setContentTitle(rows.length()+" habits ringing").setContentText("Open to control each habit separately.").setGroupSummary(true);
        // Summary actions must not accidentally operate on only the first habit.
        builder.setActions(new Notification.Action[0]);
      }
      if(Build.VERSION.SDK_INT>=29)startForeground(7301,builder.build(),ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);else startForeground(7301,builder.build());
      java.util.Set<String> keep=new java.util.HashSet<>();
      if(rows.length()>1)for(int i=0;i<rows.length();i++)keep.add("ph-alarm:"+rows.getJSONObject(i).getString("id"));
      clearChildren(keep);
      if(rows.length()>1)for(int i=0;i<rows.length();i++) { JSONObject item=rows.getJSONObject(i);manager.notify("ph-alarm:"+item.getString("id"),7302,notification(item,false).build()); }
      if(id.equals(active))return;
      release();active=id;
      int granted;
      if(Build.VERSION.SDK_INT>=26){focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(attributes).setOnAudioFocusChangeListener(focusListener,handler).build();granted=audio.requestAudioFocus(focus);}
      else granted=audio.requestAudioFocus(focusListener,AudioManager.STREAM_ALARM,AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
      Uri tone=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
      try{play(tone);}catch(Exception error){play(Uri.parse("android.resource://"+getPackageName()+"/"+R.raw.proofhabit_alarm));}
      if(granted==AudioManager.AUDIOFOCUS_REQUEST_GRANTED)player.start();
      if(vibrator!=null&&vibrator.hasVibrator()){
        long[] pattern={0,500,500};
        if(Build.VERSION.SDK_INT>=26)vibrator.vibrate(VibrationEffect.createWaveform(pattern,0),attributes);else vibrator.vibrate(pattern,0,attributes);
      }
    }catch(Exception error){Log.e("ProofHabitAlarm","Unable to play alarm",error);release();stopForeground(true);stopSelf();}
  }
  private Notification.Builder notification(JSONObject r,boolean fullScreen)throws Exception {
    String id=r.getString("id");
    Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,AlarmEngine.CHANNEL):new Notification.Builder(this);
    b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(AlarmEngine.displayTitle(this,r))
      .setContentText("Alarm ringing · "+r.optString("detail","Dismiss or snooze to stop the sound"))
      .setCategory(Notification.CATEGORY_ALARM).setPriority(Notification.PRIORITY_MAX)
      .setVisibility(r.optBoolean("hideLockScreen")?Notification.VISIBILITY_PRIVATE:Notification.VISIBILITY_PUBLIC)
      .setGroup("proofhabit-alarms").setOnlyAlertOnce(true).setOngoing(true).setAutoCancel(false).setSound(null).setDefaults(0)
      .setContentIntent(AlarmEngine.screenIntent(this,id,"show"))
      .addAction(new Notification.Action.Builder(null,"Dismiss",AlarmEngine.actionIntent(this,id,"dismiss")).build())
      .addAction(new Notification.Action.Builder(null,"Snooze",AlarmEngine.actionIntent(this,id,"snooze")).build());
    if(fullScreen)b.setFullScreenIntent(AlarmEngine.screenIntent(this,id,"show"),true);
    if(r.optBoolean("hideLockScreen")) {
      Notification.Builder publicVersion=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,AlarmEngine.CHANNEL):new Notification.Builder(this);
      b.setPublicVersion(publicVersion.setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle("ProofHabit alarm").setContentText("Unlock to view ringing habits.").setVisibility(Notification.VISIBILITY_PUBLIC).build());
      if(((android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE)).isDeviceLocked())b.setContentText("Unlock to view this ringing habit.");
    }
    if(!r.optBoolean("test"))b.addAction(new Notification.Action.Builder(null,r.optBoolean("proof")?"Open proof":"Complete habit",AlarmEngine.screenIntent(this,id,r.optBoolean("proof")?"open":"complete")).build());
    if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
    return b;
  }
  private void clearChildren(){clearChildren(java.util.Collections.emptySet());}
  private void clearChildren(java.util.Set<String> keep){NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);for(android.service.notification.StatusBarNotification n:manager.getActiveNotifications())if(n.getTag()!=null&&n.getTag().startsWith("ph-alarm:")&&!keep.contains(n.getTag()))manager.cancel(n.getTag(),n.getId());}
  private void play(Uri uri)throws Exception{
    if(player!=null)player.release();player=new MediaPlayer();player.setAudioAttributes(attributes);
    player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.setDataSource(this,uri);player.setLooping(true);player.prepare();
  }
  private void release(){
    if(player!=null){player.release();player=null;}if(vibrator!=null)vibrator.cancel();
    if(audio!=null){if(Build.VERSION.SDK_INT>=26&&focus!=null)audio.abandonAudioFocusRequest(focus);else if(Build.VERSION.SDK_INT<26)audio.abandonAudioFocus(focusListener);}
    focus=null;active=null;
  }
  @Override public void onDestroy(){running=null;handler.removeCallbacks(lockCheck);clearChildren();release();super.onDestroy();}
  @Override public IBinder onBind(Intent intent){return null;}
}
