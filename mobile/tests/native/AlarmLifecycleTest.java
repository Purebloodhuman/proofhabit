package expo.modules.proofhabitalarm;

import org.json.JSONObject;
import java.util.Collections;
import java.util.Set;

/** Runs against the actual compiled AlarmEngine and JSON library, not a mock helper. */
public class AlarmLifecycleTest {
  static void check(boolean condition,String message){if(!condition)throw new AssertionError(message);}
  public static void main(String[] args)throws Exception {
    Set<String> alive=Collections.singleton("occurrence");
    JSONObject r=new JSONObject().put("occurrenceId","occurrence").put("ringing",true).put("next",0);
    check(AlarmEngine.preserveUnfinishedRing(r,alive),"A fired one-shot must ring after its future plan disappears");
    check(!AlarmEngine.preserveUnfinishedRing(r,Collections.emptySet()),"Completion, deletion or disabled alarm must stop ringing");
    r.put("ringing",false);
    check(!AlarmEngine.preserveUnfinishedRing(r,alive),"A dismissed one-shot must not be retained or restarted");
    r.put("nativeSnooze",true);
    check(AlarmEngine.preserveUnfinishedRing(r,alive),"Native snooze must survive until encrypted store catches up");
    r.put("nativeSnooze",false).put("pendingComplete",true);
    check(AlarmEngine.preserveUnfinishedRing(r,alive),"Native completion must remain suppressed while durable commit is pending");
    check(!AlarmEngine.preserveUnfinishedRing(r,Collections.emptySet()),"Committed completion must remove the paused native request");
    JSONObject snoozed=new JSONObject().put("anchor",1000).put("interval",1800000).put("ringing",true).put("firedAt",1000);
    JSONObject acknowledged=new JSONObject().put("anchor",1000).put("interval",1800000).put("ringing",false);
    AlarmEngine.mergeRingState(snoozed,acknowledged);
    check(acknowledged.optBoolean("ringing"),"Acknowledging native snooze must not stop its current ring");
    check(acknowledged.optLong("firedAt")==1000,"Handoff must preserve the original delivery time");
    JSONObject edited=new JSONObject().put("anchor",2000).put("interval",60000).put("ringing",false);
    AlarmEngine.mergeRingState(snoozed,edited);
    check(!edited.optBoolean("ringing"),"Actual timing edits must replace the ringing request");
    JSONObject multiple=new JSONObject();
    multiple.put("b",new JSONObject().put("id","b").put("ringing",true).put("firedAt",2000));
    multiple.put("a",new JSONObject().put("id","a").put("ringing",true).put("firedAt",1000).put("proof",true));
    multiple.put("done",new JSONObject().put("id","done").put("ringing",true).put("pendingComplete",true));
    check(AlarmEngine.ringingList(multiple).length()==2,"Simultaneous alarms must both be listed, pending completion excluded");
    check(AlarmEngine.ringingList(multiple).getJSONObject(0).getString("id").equals("a"),"Oldest alarm leads the shared tone");
    multiple.getJSONObject("a").put("ringing",false);
    check(AlarmEngine.ringingList(multiple).length()==1&&AlarmEngine.ringingList(multiple).getJSONObject(0).getString("id").equals("b"),"Stopping one alarm must retain the other");
    JSONObject retained=new JSONObject().put("occurrenceId","once").put("ringing",true).put("anchor",1000).put("title","Old name");
    AlarmEngine.updatePresentation(retained,new JSONObject().put("once",new JSONObject().put("title","ProofHabit alarm").put("detail","Private reminder").put("hideLockScreen",true)));
    check(retained.getString("title").equals("ProofHabit alarm")&&retained.getBoolean("hideLockScreen"),"Privacy changes must update retained one-shot rings");
    check(retained.getBoolean("ringing")&&retained.getLong("anchor")==1000,"Presentation changes must not stop or shift a retained ring");
    System.out.println("Compiled native lifecycle checks passed, including independent simultaneous alarms.");
  }
}
