Step: THE FIX. Peer or the reviewer found what follows. Fix the cause, not the symptom. Weaken no test, guard or limit to make it pass. If a point is wrong, leave the code as it is and write why in `.peer-task/blocked.md`.

If a proven test is itself wrong, that is, it would refuse a correct implementation, correct it in its own file without demanding less, and write why in `.peer-task/wrong-test.md`: Peer proves the new version again, with and without the code, and another session judges it. Without that file, Peer puts the test back.
