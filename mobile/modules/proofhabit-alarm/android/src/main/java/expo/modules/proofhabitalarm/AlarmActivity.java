package expo.modules.proofhabitalarm;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.DateFormat;
import java.util.Date;

/** Each ringing occurrence keeps its own controls; one shared tone continues until all are stopped. */
public class AlarmActivity extends Activity {
  private final Handler handler=new Handler();
  private boolean registered;
  private boolean locked;
  private ScrollView scroll;
  private final BroadcastReceiver changes=new BroadcastReceiver(){@Override public void onReceive(Context c,Intent i){render();}};
  private final Runnable lockCheck=new Runnable(){@Override public void run(){if(isLocked()!=locked)render();handler.postDelayed(this,1000);}};
  private boolean isLocked(){return ((KeyguardManager)getSystemService(KEYGUARD_SERVICE)).isDeviceLocked();}
  @Override public void onCreate(Bundle saved){
    super.onCreate(saved);setVolumeControlStream(android.media.AudioManager.STREAM_ALARM);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(true);setTurnScreenOn(true);}
    else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    IntentFilter filter=new IntentFilter(AlarmEngine.CHANGED);filter.addAction(Intent.ACTION_USER_PRESENT);
    if(Build.VERSION.SDK_INT>=33)registerReceiver(changes,filter,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(changes,filter);
    registered=true;handleIntent();handler.postDelayed(lockCheck,1000);
  }
  @Override public void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);handleIntent();}
  private void handleIntent(){String action=getIntent().getStringExtra("action");if("complete".equals(action)||"open".equals(action)){perform(getIntent().getStringExtra("id"),action);return;}render();}
  private TextView text(String value,int size){TextView v=new TextView(this);v.setText(value);v.setTextSize(size);v.setTextColor(Color.rgb(21,49,45));v.setPadding(0,dp(8),0,dp(8));return v;}
  private void render(){
    try{
      JSONArray rows=AlarmEngine.ringingAll(this);if(rows.length()==0){finish();return;}locked=isLocked();
      int position=scroll==null?0:scroll.getScrollY();
      scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(Color.rgb(246,248,242));
      LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);layout.setPadding(dp(24),dp(36),dp(24),dp(32));scroll.addView(layout);
      TextView time=text(DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()),44);time.setGravity(Gravity.CENTER);layout.addView(time);
      layout.addView(text(rows.length()==1?"1 habit ringing":rows.length()+" habits ringing",24));
      layout.addView(text("Choose a habit below. Dismiss stops its current ring; repeats continue until completion.",16));
      if(locked&&Build.VERSION.SDK_INT>=26)addButton(layout,"Unlock to see habit details",()->((KeyguardManager)getSystemService(KEYGUARD_SERVICE)).requestDismissKeyguard(this,new KeyguardManager.KeyguardDismissCallback(){@Override public void onDismissSucceeded(){render();}}));
      for(int i=0;i<rows.length();i++){
        JSONObject r=rows.getJSONObject(i);String id=r.getString("id");
        LinearLayout card=new LinearLayout(this);card.setOrientation(LinearLayout.VERTICAL);card.setPadding(dp(16),dp(12),dp(16),dp(18));card.setBackgroundColor(Color.WHITE);
        LinearLayout.LayoutParams margin=new LinearLayout.LayoutParams(-1,-2);margin.topMargin=dp(20);layout.addView(card,margin);
        card.addView(text(AlarmEngine.displayTitle(this,r),24));
        card.addView(text(locked&&r.optBoolean("hideLockScreen")?"Unlock to view this habit.":r.optString("detail",r.optBoolean("test")?"Test alarm":"Habit reminder"),15));
        addButton(card,"Snooze "+r.optInt("snooze",10)+" min",()->perform(id,"snooze"));
        addButton(card,"Dismiss this alarm",()->perform(id,"dismiss"));
        if(!r.optBoolean("test"))addButton(card,r.optBoolean("proof")?"Open proof":"Complete this habit",()->perform(id,r.optBoolean("proof")?"open":"complete"));
      }
      setContentView(scroll);scroll.post(()->scroll.scrollTo(0,position));
    }catch(Exception error){finish();}
  }
  private void addButton(LinearLayout layout,String title,Runnable click){
    Button button=new Button(this);button.setText(title);button.setTextSize(16);button.setAllCaps(false);button.setTextColor(Color.WHITE);button.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(24,124,110)));
    LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,dp(54));params.topMargin=dp(10);layout.addView(button,params);button.setOnClickListener(v->click.run());
  }
  private void perform(String id,String action){
    try{AlarmEngine.action(this,id,action);if("complete".equals(action)||"open".equals(action)){AlarmEngine.openApp(this);finish();}else render();}
    catch(Exception error){android.widget.Toast.makeText(this,"Could not apply alarm action. Open ProofHabit.",android.widget.Toast.LENGTH_LONG).show();}
  }
  private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
  @Override public void onDestroy(){handler.removeCallbacks(lockCheck);if(registered)unregisterReceiver(changes);super.onDestroy();}
}
