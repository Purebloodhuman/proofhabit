package expo.modules.proofhabitalarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public class AlarmReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c,Intent intent){
    try {
      String action=intent.getAction();
      if(AlarmEngine.FIRE.equals(action))AlarmEngine.fire(c,intent.getStringExtra("id"));
      else if("snooze".equals(action)||"dismiss".equals(action))AlarmEngine.action(c,intent.getStringExtra("id"),action);
      else AlarmEngine.restore(c,Intent.ACTION_BOOT_COMPLETED.equals(action)||Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action));
    }catch(Exception error){Log.e("ProofHabitAlarm","Alarm operation failed",error);}
  }
}
